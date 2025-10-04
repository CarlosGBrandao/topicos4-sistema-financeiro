import prisma from '../lib/prisma.js';

export const calculateInterestAmount = (principal, interestPercent) => {
  const principalNumber = Number(principal);
  const interestNumber = Number(interestPercent);
  const interest = principalNumber * (interestNumber / 100);
  return Number(interest.toFixed(2));
};

export const calculateTotalWithInterest = (principal, interestPercent) => {
  const principalNumber = Number(principal);
  const interest = calculateInterestAmount(principalNumber, interestPercent);
  const total = principalNumber + interest;
  return Number(total.toFixed(2));
};

export const calculateDistribution = (interestAmount, ceoPercentage, partnersCount) => {
  const interest = Number(interestAmount);
  const ceoPercent = Number(ceoPercentage);
  const ceoTotal = Number((interest * (ceoPercent / 100)).toFixed(2));
  const ceoIndividual = Number((ceoTotal / 2).toFixed(2));
  const remaining = Number((interest - ceoTotal).toFixed(2));
  const partnerShare = partnersCount > 0 ? Number((remaining / partnersCount).toFixed(2)) : 0;

  return {
    ceoTotal,
    ceoIndividual,
    remaining,
    partnerShare
  };
};

export const determineOverdue = (paymentDate, status) => {
  if (!paymentDate) return false;
  const payment = new Date(paymentDate);
  const today = new Date();
  payment.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);
  if (status === 'CONCLUIDO' || status === 'CANCELADO') return false;
  return payment < today;
};

export const ensureLoanOverdue = async (loan) => {
  const overdueCalculated = determineOverdue(loan.paymentDate, loan.status);
  if (loan.overdue !== overdueCalculated) {
    await prisma.loan.update({
      where: { id: loan.id },
      data: { overdue: overdueCalculated }
    });
    return { ...loan, overdue: overdueCalculated };
  }
  return loan;
};
