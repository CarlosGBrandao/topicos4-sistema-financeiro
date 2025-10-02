import prisma from '../lib/prisma.js';
import { StatusEmprestimo } from '@prisma/client';

export const calculateTotalWithInterest = (principal, interestPercent) => {
  const principalNumber = Number(principal);
  const interestNumber = Number(interestPercent);
  const total = principalNumber + principalNumber * (interestNumber / 100);
  return Number(total.toFixed(2));
};

export const determineOverdue = (paymentDate, status) => {
  if (!paymentDate) return false;
  const payment = new Date(paymentDate);
  const today = new Date();
  payment.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);
  if (status === StatusEmprestimo.CONCLUIDO) return false;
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
