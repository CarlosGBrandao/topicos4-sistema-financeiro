import prisma from '../lib/prisma.js';
import { fmtBRL, fmtDate, fmtDateLong, orgaoLabel as formatOrgaoLabel, shortId } from '../utils/formatters.js';
import { calculateInterestAmount } from './loan.service.js';

export const roundCurrency = (value) => Number((Number(value) || 0).toFixed(2));

export const loadCeoContext = async () => {
  const ceos = await prisma.user.findMany({
    where: { role: 'CEO' },
    select: { id: true, name: true, email: true }
  });
  return { ceos, ceoCount: ceos.length };
};

export const buildLoanResponse = (loan, ceoContext) => {
  const { ceos, ceoCount } = ceoContext;
  const client = loan.client ?? {};
  const partners = (loan.loanPartners ?? [])
    .map((lp) => lp.partner)
    .filter(Boolean);
  const partnerNames = partners.map((partner) => partner.name);
  const principal = roundCurrency(loan.principal);
  const totalWithInterest = roundCurrency(loan.totalWithInterest);
  const interestPercent = roundCurrency(loan.interestPercent);
  const interestPercentDisplay = Number(interestPercent).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  const interestAmount = roundCurrency(
    loan.interestAmount || calculateInterestAmount(principal, interestPercent)
  );
  const orgaoName = loan.orgao ? formatOrgaoLabel(loan.orgao) : '';
  const ceoShareAmount = roundCurrency(loan.ceoShareAmount);
  const ceoSharePercent = roundCurrency(loan.ceoSharePercent);
  const ceoShareValue = roundCurrency(loan.ceoShareValue);
  const ceoShareEach = ceoCount > 0 ? roundCurrency(ceoShareAmount / ceoCount) : 0;
  const partnerShareTotal = roundCurrency(interestAmount - ceoShareAmount);
  const partnerShareEach = partners.length
    ? roundCurrency(partnerShareTotal / partners.length)
    : partnerShareTotal;

  const igorShare = ceos.some((ceo) => ceo.email === 'igor@amigao.local') ? ceoShareEach : 0;
  const rickShare = ceos.some((ceo) => ceo.email === 'rick.brandao@icloud.com') ? ceoShareEach : 0;

  return {
    id: loan.id,
    shortId: shortId(loan.id),
    client: {
      id: client.id ?? null,
      name: client.fullName ?? '',
      cpf: client.cpf ?? '',
      rg: client.rg ?? '',
      primaryPhone: client.primaryPhone ?? '',
      secondaryPhone: client.secondaryPhone ?? '',
      residentialAddress: client.residentialAddress ?? '',
      workAddress: client.workAddress ?? '',
      familyContactName: client.familyContactName ?? '',
      familyContactPhone: client.familyContactPhone ?? '',
      origin: client.origin ?? null
    },
    orgao: loan.orgao ?? '',
    orgaoLabel: orgaoName || loan.orgao || '',
    createdAt: loan.createdAt,
    createdAtFormatted: fmtDate(loan.createdAt),
    paymentDate: loan.paymentDate,
    paymentDateFormatted: fmtDate(loan.paymentDate),
    principal,
    principalFormatted: fmtBRL(principal),
    interestPercent,
    interestPercentFormatted: `${interestPercentDisplay}%`,
    interestAmount,
    interestAmountFormatted: fmtBRL(interestAmount),
    totalWithInterest,
    totalWithInterestFormatted: fmtBRL(totalWithInterest),
    status: loan.canceled ? 'CANCELADO' : loan.status,
    overdue: Boolean(loan.overdue),
    canceled: Boolean(loan.canceled),
    canceledAt: loan.canceledAt ?? null,
    observations: loan.observations ?? '',
    responsible: loan.responsible
      ? { id: loan.responsible.id, name: loan.responsible.name, email: loan.responsible.email }
      : null,
    responsibleReceiverId: loan.responsibleReceiverId ?? null,
    partnerNames,
    partners,
    creditorDisplayName: loan.creditorDisplayName ?? null,
    ceoShare: {
      type: loan.ceoShareType ?? 'PERCENT',
      value: ceoShareValue,
      percent: ceoSharePercent,
      amount: ceoShareAmount,
      perCeo: ceoShareEach,
      ceos: ceos.map((ceo) => ({ id: ceo.id, name: ceo.name, email: ceo.email, amount: ceoShareEach }))
    },
    igorShare,
    igorShareFormatted: fmtBRL(igorShare),
    rickShare,
    rickShareFormatted: fmtBRL(rickShare),
    partnerShare: {
      total: partnerShareTotal,
      each: partnerShareEach,
      totalFormatted: fmtBRL(partnerShareTotal),
      eachFormatted: fmtBRL(partnerShareEach)
    },
    distribution: {
      interestAmount,
      ceoShareAmount,
      ceoSharePercent,
      ceoShareEach,
      partnerShareTotal,
      partnerShareEach,
      partners: partners.map((partner) => ({
        partnerId: partner.id,
        name: partner.name,
        share: partnerShareEach
      }))
    },
    links: {
      contract: `/loans/${loan.id}/documents/contract`,
      debt: `/loans/${loan.id}/documents/debt`,
      confession: `/loans/${loan.id}/documents/confissao-divida`,
      promissory: `/loans/${loan.id}/documents/nota-promissoria`
    },
    occurrences: (loan.occurrences ?? []).map((occurrence) => ({
      id: occurrence.id,
      note: occurrence.note,
      createdAt: occurrence.createdAt,
      createdAtFormatted: fmtDateLong(occurrence.createdAt),
      user: occurrence.user
        ? { id: occurrence.user.id, name: occurrence.user.name, email: occurrence.user.email }
        : null
    }))
  };
};
