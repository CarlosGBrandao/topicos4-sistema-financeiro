import { Prisma } from '@prisma/client';
import prisma from '../lib/prisma.js';
import {
  loanCreateSchema,
  loanStatusSchema,
  loanUpdateSchema,
  occurrenceSchema
} from '../schemas/loan.schema.js';
import {
  calculateDistribution,
  calculateInterestAmount,
  calculateTotalWithInterest,
  determineOverdue,
  ensureLoanOverdue
} from '../services/loan.service.js';
import { fmtBRL, fmtDate, fmtDateLong, orgaoLabel, shortId } from '../utils/formatters.js';

const loanSelect = {
  include: {
    client: true,
    responsible: { select: { id: true, name: true, email: true } },
    loanPartners: { include: { partner: true } },
    occurrences: {
      orderBy: { createdAt: 'desc' },
      include: { user: { select: { id: true, name: true } } }
    }
  }
};

const buildLoanResponse = (loan) => {
  const partners = loan.loanPartners.map((lp) => lp.partner);
  const partnerNames = partners.map((p) => p.name);
  const principal = Number(loan.principal);
  const totalWithInterest = Number(loan.totalWithInterest);
  const interestPercent = Number(loan.interestPercent);
  const observations = loan.observations || '';
  const interestAmount = Number(loan.interestAmount);
  const ceoPercentage = Number(loan.ceoPercentage);
  const igorShare = Number(loan.igorShare);
  const rickShare = Number(loan.rickShare);
  const ceoTotal = Number((igorShare + rickShare).toFixed(2));
  const partnerTotal = Number((interestAmount - ceoTotal).toFixed(2));
  const partnerShareValue = partners.length
    ? Number((partnerTotal / partners.length).toFixed(2))
    : Number(partnerTotal.toFixed(2));

  return {
    id: loan.id,
    shortId: shortId(loan.id),
    client: {
      id: loan.client.id,
      name: loan.client.fullName,
      cpf: loan.client.cpf,
      rg: loan.client.rg,
      primaryPhone: loan.client.primaryPhone,
      secondaryPhone: loan.client.secondaryPhone,
      residentialAddress: loan.client.residentialAddress,
      workAddress: loan.client.workAddress,
      familyContactName: loan.client.familyContactName,
      familyContactPhone: loan.client.familyContactPhone,
      origin: loan.client.origin
    },
    orgao: loan.orgao,
    orgaoLabel: orgaoLabel(loan.orgao),
    createdAt: loan.createdAt,
    createdAtFormatted: fmtDate(loan.createdAt),
    paymentDate: loan.paymentDate,
    paymentDateFormatted: fmtDate(loan.paymentDate),
    principal,
    principalFormatted: fmtBRL(principal),
    interestPercent,
    interestAmount,
    interestAmountFormatted: fmtBRL(interestAmount),
    totalWithInterest,
    totalWithInterestFormatted: fmtBRL(totalWithInterest),
    status: loan.status,
    overdue: loan.overdue,
    observations,
    ceoPercentage,
    igorShare,
    igorShareFormatted: fmtBRL(igorShare),
    rickShare,
    rickShareFormatted: fmtBRL(rickShare),
    responsible: loan.responsible
      ? { id: loan.responsible.id, name: loan.responsible.name, email: loan.responsible.email }
      : null,
    partnerNames,
    partners,
    creditorDisplayName: loan.creditorDisplayName,
    links: {
      contract: `/loans/${loan.id}/documents/contract`,
      debt: `/loans/${loan.id}/documents/debt`,
      confession: `/loans/${loan.id}/documents/confissao-divida`,
      promissory: `/loans/${loan.id}/documents/nota-promissoria`
    },
    distribution: {
      interestAmount,
      ceoPercentage,
      ceoTotal,
      ceoShareEach: Number((ceoTotal / 2).toFixed(2)),
      partnerTotal,
      partnerShare: partnerShareValue,
      partnerShares: partners.map((p) => ({ partnerId: p.id, name: p.name, share: partnerShareValue }))
    },
    occurrences: loan.occurrences.map((o) => ({
      id: o.id,
      note: o.note,
      createdAt: o.createdAt,
      createdAtFormatted: fmtDateLong(o.createdAt),
      user: o.user
    }))
  };
};

const ensureLoanRelations = async (loan) => {
  const freshLoan = await prisma.loan.findUnique({ where: { id: loan.id }, ...loanSelect });
  return freshLoan ? await ensureLoanOverdue(freshLoan) : loan;
};

export const listLoans = async (req, res) => {
  try {
    const {
      query,
      orgao,
      partnerId,
      status,
      startDate,
      endDate,
      page = 1,
      pageSize = 10
    } = req.query;

    const filters = [];

    if (query) {
      filters.push({
        client: {
          OR: [
            { fullName: { contains: String(query) } },
            { cpf: { contains: String(query).replace(/\D/g, '') } },
            { rg: { contains: String(query) } }
          ]
        }
      });
    }

    if (orgao) filters.push({ orgao });
    if (partnerId) filters.push({ loanPartners: { some: { partnerId } } });
    if (status) filters.push({ status });

    if (startDate || endDate) {
      filters.push({
        createdAt: {
          gte: startDate ? new Date(startDate) : undefined,
          lte: endDate ? new Date(endDate) : undefined
        }
      });
    }

    const where = filters.length ? { AND: filters } : undefined;
    const take = Number(pageSize) || 10;
    const skip = (Number(page) - 1) * take;

    const [total, loans] = await Promise.all([
      prisma.loan.count({ where }),
      prisma.loan.findMany({ where, skip, take, orderBy: { createdAt: 'desc' }, ...loanSelect })
    ]);

    const normalized = [];
    for (const loan of loans) {
      const ensured = await ensureLoanRelations(loan);
      normalized.push(buildLoanResponse(ensured));
    }

    res.json({ data: { items: normalized, total, page: Number(page), pageSize: take }, error: null });
  } catch {
    res.status(500).json({ data: null, error: 'Erro ao listar empréstimos' });
  }
};

const upsertClient = async (tx, clientPayload) => {
  const normalizedCpf = clientPayload.cpf;
  const existingClient = await tx.client.findUnique({ where: { cpf: normalizedCpf } });
  if (existingClient) {
    return tx.client.update({ where: { id: existingClient.id }, data: clientPayload });
  }
  return tx.client.create({ data: clientPayload });
};

const syncLoanPartners = async (tx, loanId, partnerIds = []) => {
  await tx.loanPartner.deleteMany({ where: { loanId } });
  if (!partnerIds?.length) return;
  await tx.loanPartner.createMany({
    data: partnerIds.map((partnerId) => ({ loanId, partnerId }))
  });
};

export const createLoan = async (req, res) => {
  try {
    const payload = loanCreateSchema.parse(req.body);
    const responsible = await prisma.user.findUnique({ where: { id: payload.responsibleId } });
    if (!responsible || responsible.role !== 'CEO') {
      return res.status(400).json({ data: null, error: 'Responsável inválido' });
    }

    const totalWithInterest = calculateTotalWithInterest(payload.principal, payload.interestPercent);
    const interestAmount = calculateInterestAmount(payload.principal, payload.interestPercent);
    const distribution = calculateDistribution(interestAmount, payload.ceoPercentage, payload.partnerIds?.length || 0);
    const overdue = determineOverdue(payload.paymentDate, payload.status);

    const result = await prisma.$transaction(async (tx) => {
      const clientData = {
        ...payload.client,
        cpf: payload.client.cpf,
        primaryPhone: payload.client.primaryPhone,
        secondaryPhone: payload.client.secondaryPhone,
        familyContactPhone: payload.client.familyContactPhone
      };

      const client = await upsertClient(tx, clientData);

      const loan = await tx.loan.create({
        data: {
          clientId: client.id,
          orgao: payload.orgao,
          paymentDate: payload.paymentDate,
          principal: new Prisma.Decimal(payload.principal),
          interestPercent: new Prisma.Decimal(payload.interestPercent),
          status: payload.status,
          totalWithInterest: new Prisma.Decimal(totalWithInterest),
          overdue,
          creditorDisplayName: payload.creditorDisplayName,
          observations: payload.observations,
          ceoPercentage: new Prisma.Decimal(payload.ceoPercentage),
          interestAmount: new Prisma.Decimal(interestAmount),
          igorShare: new Prisma.Decimal(distribution.ceoIndividual),
          rickShare: new Prisma.Decimal(distribution.ceoIndividual),
          responsibleId: payload.responsibleId
        }
      });

      if (payload.partnerIds?.length) {
        await syncLoanPartners(tx, loan.id, payload.partnerIds);
      }

      return tx.loan.findUnique({ where: { id: loan.id }, ...loanSelect });
    });

    const ensured = await ensureLoanRelations(result);
    res.status(201).json({ data: buildLoanResponse(ensured), error: null });
  } catch (error) {
    if (error?.issues) {
      return res.status(400).json({ data: null, error: error.issues.map((i) => i.message).join(', ') });
    }
    res.status(500).json({ data: null, error: 'Erro ao criar empréstimo' });
  }
};

export const updateLoan = async (req, res) => {
  try {
    const { id } = req.params;
    const payload = loanUpdateSchema.parse(req.body);

    const existing = await prisma.loan.findUnique({ where: { id }, include: { client: true, loanPartners: true } });
    if (!existing) {
      return res.status(404).json({ data: null, error: 'Empréstimo não encontrado' });
    }

    if (existing.status === 'CANCELADO') {
      return res.status(400).json({ data: null, error: 'Empréstimos cancelados não podem ser alterados' });
    }

    if (payload.status === 'CANCELADO') {
      return res.status(400).json({ data: null, error: 'Use o fluxo de cancelamento dedicado' });
    }

    if (payload.responsibleId) {
      const responsible = await prisma.user.findUnique({ where: { id: payload.responsibleId } });
      if (!responsible || responsible.role !== 'CEO') {
        return res.status(400).json({ data: null, error: 'Responsável inválido' });
      }
    }

    const clientData = payload.client
      ? { ...existing.client, ...payload.client }
      : null;

    const principal = payload.principal ?? Number(existing.principal);
    const interestPercent = payload.interestPercent ?? Number(existing.interestPercent);
    const ceoPercentage = payload.ceoPercentage ?? Number(existing.ceoPercentage);
    const interestAmount = calculateInterestAmount(principal, interestPercent);
    const totalWithInterest = calculateTotalWithInterest(principal, interestPercent);
    const partnersCount = payload.partnerIds
      ? payload.partnerIds.length
      : existing.loanPartners?.length || 0;
    const distribution = calculateDistribution(interestAmount, ceoPercentage, partnersCount);

    const updatedLoan = await prisma.$transaction(async (tx) => {
      if (clientData) {
        await tx.client.update({ where: { id: existing.clientId }, data: clientData });
      }

      const loan = await tx.loan.update({
        where: { id },
        data: {
          orgao: payload.orgao ?? existing.orgao,
          paymentDate: payload.paymentDate ?? existing.paymentDate,
          principal: new Prisma.Decimal(principal),
          interestPercent: new Prisma.Decimal(interestPercent),
          status: payload.status ?? existing.status,
          totalWithInterest: new Prisma.Decimal(totalWithInterest),
          overdue: determineOverdue(
            payload.paymentDate ?? existing.paymentDate,
            payload.status ?? existing.status
          ),
          creditorDisplayName: payload.creditorDisplayName ?? existing.creditorDisplayName,
          observations: payload.observations ?? existing.observations,
          ceoPercentage: new Prisma.Decimal(ceoPercentage),
          interestAmount: new Prisma.Decimal(interestAmount),
          igorShare: new Prisma.Decimal(distribution.ceoIndividual),
          rickShare: new Prisma.Decimal(distribution.ceoIndividual),
          responsibleId: payload.responsibleId ?? existing.responsibleId
        }
      });

      if (payload.partnerIds) {
        await syncLoanPartners(tx, id, payload.partnerIds);
      }

      return tx.loan.findUnique({ where: { id: loan.id }, ...loanSelect });
    });

    const ensured = await ensureLoanRelations(updatedLoan);
    res.json({ data: buildLoanResponse(ensured), error: null });
  } catch (error) {
    if (error?.issues) {
      return res.status(400).json({ data: null, error: error.issues.map((i) => i.message).join(', ') });
    }
    res.status(500).json({ data: null, error: 'Erro ao atualizar empréstimo' });
  }
};

export const updateLoanStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const payload = loanStatusSchema.parse(req.body);
    const loan = await prisma.loan.findUnique({ where: { id }, ...loanSelect });
    if (!loan) {
      return res.status(404).json({ data: null, error: 'Empréstimo não encontrado' });
    }
    if (loan.status === 'CANCELADO') {
      return res.status(400).json({ data: null, error: 'Empréstimos cancelados não podem ter status alterado' });
    }
    const overdue = payload.status === 'CONCLUIDO' ? false : loan.paymentDate < new Date();
    const updated = await prisma.loan.update({
      where: { id },
      data: {
        status: payload.status,
        overdue: payload.status === 'CANCELADO' ? false : overdue
      }
    });
    const refreshed = await prisma.loan.findUnique({ where: { id: updated.id }, ...loanSelect });
    const ensured = await ensureLoanRelations(refreshed);
    res.json({ data: buildLoanResponse(ensured), error: null });
  } catch (error) {
    if (error?.issues) {
      return res.status(400).json({ data: null, error: error.issues.map((i) => i.message).join(', ') });
    }
    res.status(500).json({ data: null, error: 'Erro ao atualizar status' });
  }
};

export const cancelLoan = async (req, res) => {
  try {
    const { id } = req.params;
    const loan = await prisma.loan.findUnique({ where: { id }, ...loanSelect });
    if (!loan) {
      return res.status(404).json({ data: null, error: 'Empréstimo não encontrado' });
    }
    if (loan.status === 'CANCELADO') {
      return res.status(400).json({ data: null, error: 'Empréstimo já cancelado' });
    }

    const updated = await prisma.loan.update({
      where: { id },
      data: { status: 'CANCELADO', overdue: false }
    });

    const refreshed = await prisma.loan.findUnique({ where: { id: updated.id }, ...loanSelect });
    const ensured = await ensureLoanRelations(refreshed);
    res.json({ data: buildLoanResponse(ensured), error: null });
  } catch (error) {
    console.error(error);
    res.status(500).json({ data: null, error: 'Erro ao cancelar empréstimo' });
  }
};

export const getLoanById = async (req, res) => {
  try {
    const { id } = req.params;
    const loan = await prisma.loan.findUnique({ where: { id }, ...loanSelect });
    if (!loan) {
      return res.status(404).json({ data: null, error: 'Empréstimo não encontrado' });
    }
    const ensured = await ensureLoanRelations(loan);
    res.json({ data: buildLoanResponse(ensured), error: null });
  } catch {
    res.status(500).json({ data: null, error: 'Erro ao obter empréstimo' });
  }
};

export const createOccurrence = async (req, res) => {
  try {
    const { id } = req.params;
    const payload = occurrenceSchema.parse(req.body);
    const loan = await prisma.loan.findUnique({ where: { id } });
    if (!loan) {
      return res.status(404).json({ data: null, error: 'Empréstimo não encontrado' });
    }

    const occurrence = await prisma.occurrence.create({
      data: {
        loanId: id,
        userId: req.user.id,
        note: payload.note
      }
    });

    res.status(201).json({ data: occurrence, error: null });
  } catch (error) {
    if (error?.issues) {
      return res.status(400).json({ data: null, error: error.issues.map((i) => i.message).join(', ') });
    }
    res.status(500).json({ data: null, error: 'Erro ao registrar ocorrência' });
  }
};
