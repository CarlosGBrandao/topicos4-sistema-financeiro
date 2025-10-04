import prisma from '../lib/prisma.js';

export class CeoShareExceedsInterestError extends Error {
  constructor() {
    super('CEO_SHARE_EXCEEDS_INTEREST');
    this.name = 'CeoShareExceedsInterestError';
    this.code = 'CEO_SHARE_EXCEEDS_INTEREST';
  }
}

export const clampPercent = (value) => {
  if (!Number.isFinite(value)) return 0;
  if (value < 0) return 0;
  if (value > 100) return 100;
  return value;
};

export const calculateInterestAmount = (principal, interestPercent) => {
  const principalNumber = Number(principal) || 0;
  const interestNumber = Number(interestPercent) || 0;
  const interest = principalNumber * (interestNumber / 100);
  return Number(interest.toFixed(2));
};

export const calculateTotalWithInterest = (principal, interestPercent) => {
  const principalNumber = Number(principal) || 0;
  const interest = calculateInterestAmount(principalNumber, interestPercent);
  const total = principalNumber + interest;
  return Number(total.toFixed(2));
};

export const normalizeCeoShare = (interestAmount, ceoShareType, ceoShareValue) => {
  const lucroTotal = Number(interestAmount) || 0;
  const rawValue = Number(ceoShareValue) || 0;

  if (ceoShareType === 'PERCENT') {
    if (lucroTotal <= 0) {
      return {
        ceoSharePercent: 0,
        ceoShareAmount: 0
      };
    }

    const percent = clampPercent(rawValue);
    const amount = Number((lucroTotal * (percent / 100)).toFixed(2));
    return {
      ceoSharePercent: Number(percent.toFixed(2)),
      ceoShareAmount: amount
    };
  }

  if (rawValue > lucroTotal) {
    throw new CeoShareExceedsInterestError();
  }

  const amount = lucroTotal <= 0 ? 0 : Number(rawValue.toFixed(2));
  const percent = lucroTotal === 0 ? 0 : Number(((amount / lucroTotal) * 100).toFixed(4));
  return {
    ceoSharePercent: Number(percent.toFixed(2)),
    ceoShareAmount: amount
  };
};

export const calculateDistribution = async ({
  principal,
  interestPercent,
  ceoShareType,
  ceoShareValue,
  partnersCount
}) => {
  const interestAmount = calculateInterestAmount(principal, interestPercent);
  const { ceoSharePercent, ceoShareAmount } = normalizeCeoShare(
    interestAmount,
    ceoShareType,
    ceoShareValue
  );

  const ceoCount = await prisma.user.count({ where: { role: 'CEO' } });
  const ceoShareEach = ceoCount > 0 ? Number((ceoShareAmount / ceoCount).toFixed(2)) : 0;
  const remaining = Math.max(Number((interestAmount - ceoShareAmount).toFixed(2)), 0);
  const partnerShareEach =
    partnersCount > 0 ? Number((remaining / partnersCount).toFixed(2)) : remaining;

  return {
    interestAmount,
    ceoSharePercent,
    ceoShareAmount,
    ceoShareEach,
    ceoCount,
    partnerShareTotal: remaining,
    partnerShareEach
  };
};

export const determineOverdue = (paymentDate, status, canceled = false) => {
  if (!paymentDate || canceled) return false;
  const payment = new Date(paymentDate);
  const today = new Date();
  payment.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);
  if (status === 'CONCLUIDO' || status === 'CANCELADO') return false;
  return payment < today;
};

export const ensureLoanOverdue = async (loan) => {
  const overdueCalculated = determineOverdue(loan.paymentDate, loan.status, loan.canceled);
  if (loan.overdue !== overdueCalculated) {
    await prisma.loan.update({
      where: { id: loan.id },
      data: { overdue: overdueCalculated }
    });
    return { ...loan, overdue: overdueCalculated };
  }
  return loan;
};
