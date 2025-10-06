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
  calculateTotalWithInterest,
  determineOverdue,
  ensureLoanOverdue,
  CeoShareExceedsInterestError
} from '../services/loan.service.js';
import { buildLoanResponse, loadCeoContext } from '../services/loan.presenter.js';

const loanSelect = {
  include: {
    client: true,
    responsible: { select: { id: true, name: true, email: true } },
    loanPartners: { include: { partner: true } },
    occurrences: {
      orderBy: { createdAt: 'desc' },
      include: { user: { select: { id: true, name: true, email: true } } }
    }
  }
};

const loadLoanWithRelations = async (id) => prisma.loan.findUnique({ where: { id }, ...loanSelect });

const ensureLoanRelations = async (loan) => {
  if (!loan) return null;
  const freshLoan = await loadLoanWithRelations(loan.id);
  const target = freshLoan ?? loan;
  return ensureLoanOverdue(target);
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

const parsePositiveInt = (value, defaultValue) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : defaultValue;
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
      page: rawPage,
      pageSize: rawPageSize
    } = req.query;

    const page = parsePositiveInt(rawPage, 1);
    const pageSize = parsePositiveInt(rawPageSize, 10);

    const filters = [{ canceled: false }];

    if (query) {
      const normalized = String(query).trim();
      filters.push({
        client: {
          OR: [
            { fullName: { contains: normalized, mode: 'insensitive' } },
            { cpf: { contains: normalized.replace(/\D/g, '') } },
            { rg: { contains: normalized } }
          ]
        }
      });
    }

    if (orgao) filters.push({ orgao: String(orgao) });
    if (partnerId) filters.push({ loanPartners: { some: { partnerId: String(partnerId) } } });
    if (status && status !== 'CANCELADO') filters.push({ status: String(status) });

    if (startDate || endDate) {
      filters.push({
        createdAt: {
          gte: startDate ? new Date(startDate) : undefined,
          lte: endDate ? new Date(endDate) : undefined
        }
      });
    }

    const where = filters.length ? { AND: filters } : undefined;
    const skip = (page - 1) * pageSize;

    const [total, loans, ceoContext] = await Promise.all([
      prisma.loan.count({ where }),
      prisma.loan.findMany({ where, skip, take: pageSize, orderBy: { createdAt: 'desc' }, ...loanSelect }),
      loadCeoContext()
    ]);

    const items = [];
    for (const loan of loans) {
      const ensured = await ensureLoanRelations(loan);
      items.push(buildLoanResponse(ensured, ceoContext));
    }

    res.json({ data: { items, total, page, pageSize }, error: null });
  } catch (error) {
    console.error(error);
    res.status(500).json({ data: null, error: 'LOANS_LIST_FAILED' });
  }
};

export const createLoan = async (req, res) => {
  try {
    const payload = loanCreateSchema.parse(req.body);

    const responsible = await prisma.user.findUnique({ where: { id: payload.responsibleReceiverId } });
    if (!responsible || responsible.role !== 'CEO') {
      return res.status(400).json({ data: null, error: 'Responsável inválido' });
    }

    const distribution = await calculateDistribution({
      principal: payload.principal,
      interestPercent: payload.interestPercent,
      ceoShareType: payload.ceoShareType,
      ceoShareValue: payload.ceoShareValue,
      partnersCount: payload.partnerIds?.length || 0
    });

    const totalWithInterest = calculateTotalWithInterest(payload.principal, payload.interestPercent);
    const overdue = determineOverdue(payload.paymentDate, payload.status, false);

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
          interestAmount: new Prisma.Decimal(distribution.interestAmount),
          ceoShareType: payload.ceoShareType,
          ceoShareValue: new Prisma.Decimal(payload.ceoShareValue),
          ceoSharePercent: new Prisma.Decimal(distribution.ceoSharePercent),
          ceoShareAmount: new Prisma.Decimal(distribution.ceoShareAmount),
          overdue,
          creditorDisplayName: payload.creditorDisplayName,
          observations: payload.observations,
          responsibleReceiverId: payload.responsibleReceiverId,
          canceled: false
        }
      });

      if (payload.partnerIds?.length) {
        await syncLoanPartners(tx, loan.id, payload.partnerIds);
      }

      return await tx.loan.findUnique({
        where: { id: loan.id },
        ...loanSelect
      });
    });

    const ceoContext = await loadCeoContext();
    const ensured = await ensureLoanRelations(result);
    res.status(201).json({ data: buildLoanResponse(ensured, ceoContext), error: null });
  } catch (error) {
    if (error instanceof CeoShareExceedsInterestError) {
      return res.status(400).json({ data: null, error: error.code });
    }

    if (error?.issues) {
      return res.status(400).json({ data: null, error: error.issues.map((issue) => issue.message).join(', ') });
    }

    console.error(error);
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

    if (existing.canceled || existing.status === 'CANCELADO') {
      return res.status(400).json({ data: null, error: 'Empréstimos cancelados não podem ser alterados' });
    }

    if (payload.status === 'CANCELADO') {
      return res.status(400).json({ data: null, error: 'Use o fluxo de cancelamento dedicado' });
    }

    if (payload.responsibleReceiverId) {
      const responsible = await prisma.user.findUnique({ where: { id: payload.responsibleReceiverId } });
      if (!responsible || responsible.role !== 'CEO') {
        return res.status(400).json({ data: null, error: 'Responsável inválido' });
      }
    }

    const principal = payload.principal ?? Number(existing.principal);
    const interestPercent = payload.interestPercent ?? Number(existing.interestPercent);
    const ceoShareType = payload.ceoShareType ?? existing.ceoShareType;
    const ceoShareValue = payload.ceoShareValue ?? Number(existing.ceoShareValue);
    const partnersCount = payload.partnerIds
      ? payload.partnerIds.length
      : existing.loanPartners?.length || 0;

    const distribution = await calculateDistribution({
      principal,
      interestPercent,
      ceoShareType,
      ceoShareValue,
      partnersCount
    });

    const totalWithInterest = calculateTotalWithInterest(principal, interestPercent);
    const overdue = determineOverdue(
      payload.paymentDate ?? existing.paymentDate,
      payload.status ?? existing.status,
      existing.canceled
    );

    const updatedLoan = await prisma.$transaction(async (tx) => {
      if (payload.client) {
        await tx.client.update({
          where: { id: existing.clientId },
          data: payload.client
        });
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
          interestAmount: new Prisma.Decimal(distribution.interestAmount),
          ceoShareType,
          ceoShareValue: new Prisma.Decimal(ceoShareValue),
          ceoSharePercent: new Prisma.Decimal(distribution.ceoSharePercent),
          ceoShareAmount: new Prisma.Decimal(distribution.ceoShareAmount),
          overdue,
          creditorDisplayName: payload.creditorDisplayName ?? existing.creditorDisplayName,
          observations: payload.observations ?? existing.observations,
          responsibleReceiverId: payload.responsibleReceiverId ?? existing.responsibleReceiverId
        }
      });

      if (payload.partnerIds) {
        await syncLoanPartners(tx, id, payload.partnerIds);
      }

      return loadLoanWithRelations(loan.id);
    });

    const ceoContext = await loadCeoContext();
    const ensured = await ensureLoanRelations(updatedLoan);
    res.json({ data: buildLoanResponse(ensured, ceoContext), error: null });
  } catch (error) {
    if (error instanceof CeoShareExceedsInterestError) {
      return res.status(400).json({ data: null, error: error.code });
    }

    if (error?.issues) {
      return res.status(400).json({ data: null, error: error.issues.map((issue) => issue.message).join(', ') });
    }

    console.error(error);
    res.status(500).json({ data: null, error: 'Erro ao atualizar empréstimo' });
  }
};

export const updateLoanStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const payload = loanStatusSchema.parse(req.body);

    const loan = await loadLoanWithRelations(id);
    if (!loan) {
      return res.status(404).json({ data: null, error: 'Empréstimo não encontrado' });
    }

    if (loan.canceled || loan.status === 'CANCELADO') {
      return res.status(400).json({ data: null, error: 'Empréstimos cancelados não podem ter status alterado' });
    }

    const overdue = determineOverdue(loan.paymentDate, payload.status, loan.canceled);

    const updated = await prisma.loan.update({
      where: { id },
      data: {
        status: payload.status,
        overdue
      }
    });

    const [refreshed, ceoContext] = await Promise.all([
      ensureLoanRelations(await loadLoanWithRelations(updated.id)),
      loadCeoContext()
    ]);

    res.json({ data: buildLoanResponse(refreshed, ceoContext), error: null });
  } catch (error) {
    if (error?.issues) {
      return res.status(400).json({ data: null, error: error.issues.map((issue) => issue.message).join(', ') });
    }

    console.error(error);
    res.status(500).json({ data: null, error: 'Erro ao atualizar status' });
  }
};

export const cancelLoan = async (req, res) => {
  try {
    const { id } = req.params;
    const loan = await loadLoanWithRelations(id);
    if (!loan) {
      return res.status(404).json({ data: null, error: 'Empréstimo não encontrado' });
    }

    if (loan.canceled || loan.status === 'CANCELADO') {
      return res.status(400).json({ data: null, error: 'Empréstimo já cancelado' });
    }

    await prisma.loan.update({
      where: { id },
      data: { status: 'CANCELADO', canceled: true, canceledAt: new Date(), overdue: false }
    });

    const ceoContext = await loadCeoContext();
    const ensured = await ensureLoanRelations(await loadLoanWithRelations(id));
    res.json({ data: buildLoanResponse(ensured, ceoContext), error: null });
  } catch (error) {
    console.error(error);
    res.status(500).json({ data: null, error: 'Erro ao cancelar empréstimo' });
  }
};

export const getLoanById = async (req, res) => {
  try {
    const { id } = req.params;
    const loan = await loadLoanWithRelations(id);
    if (!loan) {
      return res.status(404).json({ data: null, error: 'Empréstimo não encontrado' });
    }

    const ceoContext = await loadCeoContext();
    const ensured = await ensureLoanRelations(loan);
    res.json({ data: buildLoanResponse(ensured, ceoContext), error: null });
  } catch (error) {
    console.error(error);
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
      return res.status(400).json({ data: null, error: error.issues.map((issue) => issue.message).join(', ') });
    }

    console.error(error);
    res.status(500).json({ data: null, error: 'Erro ao registrar ocorrência' });
  }
};
