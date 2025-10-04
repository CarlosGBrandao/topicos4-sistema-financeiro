import prisma from '../lib/prisma.js';
import { ensureLoanOverdue } from '../services/loan.service.js';

const sumLoansField = (loans, field) =>
  loans.reduce((acc, loan) => acc + Number(loan[field] || 0), 0);

const generateMonthlySeries = (loans, monthsBack = 12) => {
  const result = [];
  const now = new Date();
  for (let i = monthsBack - 1; i >= 0; i -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const month = date.getMonth();
    const year = date.getFullYear();
    const key = `${year}-${String(month + 1).padStart(2, '0')}`;
    const monthLoans = loans.filter((loan) => {
      const created = new Date(loan.createdAt);
      return created.getMonth() === month && created.getFullYear() === year;
    });
    result.push({
      key,
      label: date.toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }),
      principal: Number(sumLoansField(monthLoans, 'principal').toFixed(2)),
      totalWithInterest: Number(sumLoansField(monthLoans, 'totalWithInterest').toFixed(2))
    });
  }
  return result;
};

const generateDailySeries = (loans) => {
  const result = [];
  const now = new Date();
  const daysInMonth = now.getDate();
  const month = now.getMonth();
  const year = now.getFullYear();

  for (let day = 1; day <= daysInMonth; day += 1) {
    const dailyLoans = loans.filter((loan) => {
      const created = new Date(loan.createdAt);
      return created.getFullYear() === year && created.getMonth() === month && created.getDate() === day;
    });
    result.push({
      key: `${year}-${month + 1}-${day}`,
      label: String(day).padStart(2, '0'),
      principal: Number(sumLoansField(dailyLoans, 'principal').toFixed(2)),
      totalWithInterest: Number(sumLoansField(dailyLoans, 'totalWithInterest').toFixed(2))
    });
  }
  return result;
};

export const getDashboardSummary = async (req, res) => {
  try {
    const now = new Date();
    const yearStart = new Date(now.getFullYear(), 0, 1);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthsBackStart = new Date(now.getFullYear(), now.getMonth() - 11, 1);

    const baseWhere = { status: { not: 'CANCELADO' } };
    const [partners, loansYear, loansMonthRange] = await Promise.all([
      prisma.partner.count({ where: { active: true } }),
      prisma.loan.findMany({
        where: { ...baseWhere, createdAt: { gte: yearStart } },
        include: { client: true }
      }),
      prisma.loan.findMany({
        where: { ...baseWhere, createdAt: { gte: monthsBackStart } },
        include: { client: true }
      })
    ]);

    const overdueLoansRaw = await prisma.loan.findMany({
      where: { status: { notIn: ['CONCLUIDO', 'CANCELADO'] } },
      include: { client: true }
    });

    const overdueLoans = [];
    for (const loan of overdueLoansRaw) {
      const ensured = await ensureLoanOverdue(loan);
      if (ensured.overdue) overdueLoans.push(ensured);
    }

    const totalYear = sumLoansField(loansYear, 'totalWithInterest');
    const overdueCount = overdueLoans.length;
    const overdueTotal = sumLoansField(overdueLoans, 'totalWithInterest');
    const interestTotal = sumLoansField(loansYear, 'interestAmount');

    const monthlySeries = generateMonthlySeries(loansMonthRange, 12);
    const monthLoans = loansMonthRange.filter((loan) => loan.createdAt >= monthStart);
    const dailySeries = generateDailySeries(monthLoans);

    res.json({
      data: {
        cards: {
          activePartners: partners,
          totalYear: Number(totalYear.toFixed(2)),
          interestYear: Number(interestTotal.toFixed(2)),
          overdueCount,
          overdueTotal: Number(overdueTotal.toFixed(2))
        },
        charts: {
          annual: monthlySeries,
          monthly: dailySeries
        }
      },
      error: null
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ data: null, error: 'Erro ao carregar dashboard' });
  }
};
