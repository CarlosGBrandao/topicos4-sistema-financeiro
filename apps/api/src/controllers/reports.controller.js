import PdfPrinter from 'pdfmake';
import { format } from 'date-fns';
import ptBR from 'date-fns/locale/pt-BR/index.js';
import prisma from '../lib/prisma.js';
import { getPdfFonts } from '../pdf/fonts.js';
import { buildLoanResponse, loadCeoContext, roundCurrency } from '../services/loan.presenter.js';
import { fmtBRL } from '../utils/formatters.js';

const reportLoanSelect = {
  include: {
    client: true,
    responsible: { select: { id: true, name: true, email: true } },
    loanPartners: { include: { partner: true } }
  }
};

const streamPdf = (res, docDefinition, filename) => {
  const printer = new PdfPrinter(getPdfFonts());
  const pdfDoc = printer.createPdfKitDocument(docDefinition);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  pdfDoc.pipe(res);
  pdfDoc.end();
};

const streamCsv = (res, filename, rows) => {
  const csv = rows.map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(`\uFEFF${csv}`);
};

const parseDate = (value) => {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
};

const parseIdsParam = (value) => {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value.flatMap((item) => parseIdsParam(item));
  }
  return String(value)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
};

const buildBaseFilters = ({ from, to, partnerIds, receiverIds, orgao, status, origin }) => {
  const filters = [{ canceled: false }];

  const dateFrom = parseDate(from);
  const dateTo = parseDate(to);
  if (dateFrom || dateTo) {
    filters.push({
      paymentDate: {
        gte: dateFrom,
        lte: dateTo
      }
    });
  }

  if (partnerIds?.length) {
    filters.push({ loanPartners: { some: { partnerId: { in: partnerIds } } } });
  }

  if (receiverIds?.length) {
    filters.push({ responsibleReceiverId: { in: receiverIds } });
  }

  if (orgao) {
    filters.push({ orgao: String(orgao) });
  }

  if (status && status !== 'CANCELADO') {
    filters.push({ status: String(status) });
  }

  if (origin) {
    filters.push({ client: { origin: String(origin) } });
  }

  return filters;
};

const formatGroupLabel = (date, groupBy) => {
  if (!date) return 'Sem data';
  const target = new Date(date);
  if (groupBy === 'month') {
    return format(target, 'MMMM yyyy', { locale: ptBR });
  }
  return format(target, 'dd/MM/yyyy', { locale: ptBR });
};

const buildDividendsDataset = async (filters) => {
  const partnerIds = parseIdsParam(filters.partnerId);
  const receiverIds = parseIdsParam(filters.receiverId);

  const where = { AND: buildBaseFilters({
    from: filters.from,
    to: filters.to,
    partnerIds,
    receiverIds
  }) };

  const [loans, ceoContext] = await Promise.all([
    prisma.loan.findMany({ where, orderBy: { paymentDate: 'asc' }, ...reportLoanSelect }),
    loadCeoContext()
  ]);

  const loanRows = loans.map((loan) => buildLoanResponse({ ...loan, occurrences: [] }, ceoContext));

  const summary = { totalCEOs: 0, totalParceiros: 0, totalGeral: 0 };
  const ceoTotals = new Map();
  const partnerTotals = new Map();

  ceoContext.ceos.forEach((ceo) => {
    ceoTotals.set(ceo.id, { id: ceo.id, name: ceo.name, value: 0 });
  });

  loanRows.forEach((loan) => {
    summary.totalCEOs += loan.ceoShare.amount;
    summary.totalParceiros += loan.partnerShare.total;
    summary.totalGeral += loan.interestAmount;

    loan.ceoShare.ceos.forEach((share) => {
      const entry = ceoTotals.get(share.id) || { id: share.id, name: share.name, value: 0 };
      entry.value += share.amount;
      ceoTotals.set(share.id, entry);
    });

    loan.distribution.partners.forEach((partner) => {
      const current = partnerTotals.get(partner.name) || { name: partner.name, value: 0 };
      current.value += partner.share;
      partnerTotals.set(partner.name, current);
    });
  });

  const ceos = Array.from(ceoTotals.values()).map((ceo) => ({
    name: ceo.name,
    value: roundCurrency(ceo.value)
  }));

  const partners = Array.from(partnerTotals.values()).map((partner) => ({
    name: partner.name,
    value: roundCurrency(partner.value)
  }));

  return {
    summary: {
      totalCEOs: roundCurrency(summary.totalCEOs),
      totalParceiros: roundCurrency(summary.totalParceiros),
      totalGeral: roundCurrency(summary.totalGeral)
    },
    ceos,
    partners,
    loans: loanRows
  };
};

const buildLoansDataset = async (filters) => {
  const partnerIds = parseIdsParam(filters.partnerId);
  const receiverIds = parseIdsParam(filters.receiverId);

  const where = { AND: buildBaseFilters({
    from: filters.from,
    to: filters.to,
    partnerIds,
    receiverIds,
    orgao: filters.orgao,
    status: filters.status,
    origin: filters.origin
  }) };

  const groupBy = filters.groupBy === 'month' ? 'month' : 'day';

  const [loans, ceoContext] = await Promise.all([
    prisma.loan.findMany({ where, orderBy: { paymentDate: 'asc' }, ...reportLoanSelect }),
    loadCeoContext()
  ]);

  const loanRows = loans.map((loan) => buildLoanResponse({ ...loan, occurrences: [] }, ceoContext));

  const totals = loanRows.reduce(
    (acc, loan) => {
      acc.count += 1;
      acc.totalPrincipal += loan.principal;
      acc.totalInterest += loan.interestAmount;
      acc.totalWithInterest += loan.totalWithInterest;
      return acc;
    },
    { count: 0, totalPrincipal: 0, totalInterest: 0, totalWithInterest: 0 }
  );

  const averageTicket = totals.count > 0 ? totals.totalPrincipal / totals.count : 0;

  const byPartner = new Map();
  const byOrgao = new Map();
  const groups = new Map();

  loanRows.forEach((loan) => {
    loan.distribution.partners.forEach((partner) => {
      const current = byPartner.get(partner.name) || { name: partner.name, value: 0 };
      current.value += partner.share;
      byPartner.set(partner.name, current);
    });

    const orgaoName = loan.orgaoLabel || loan.orgao;
    const orgaoEntry = byOrgao.get(orgaoName) || { name: orgaoName, value: 0 };
    orgaoEntry.value += loan.interestAmount;
    byOrgao.set(orgaoName, orgaoEntry);

    const label = formatGroupLabel(loan.paymentDate, groupBy);
    const group = groups.get(label) || { label, loans: [], totalPrincipal: 0, totalInterest: 0, totalWithInterest: 0 };
    group.loans.push(loan);
    group.totalPrincipal += loan.principal;
    group.totalInterest += loan.interestAmount;
    group.totalWithInterest += loan.totalWithInterest;
    groups.set(label, group);
  });

  const rows = Array.from(groups.values()).map((group) => ({
    label: group.label,
    totalPrincipal: roundCurrency(group.totalPrincipal),
    totalInterest: roundCurrency(group.totalInterest),
    totalWithInterest: roundCurrency(group.totalWithInterest),
    loans: group.loans
  }));

  return {
    summary: {
      totalLoans: totals.count,
      ticketMedio: roundCurrency(averageTicket),
      totalBruto: roundCurrency(totals.totalPrincipal),
      totalJuros: roundCurrency(totals.totalInterest),
      totalRecebido: roundCurrency(totals.totalWithInterest)
    },
    breakdowns: {
      partners: Array.from(byPartner.values()).map((partner) => ({
        name: partner.name,
        value: roundCurrency(partner.value)
      })),
      orgaos: Array.from(byOrgao.values()).map((item) => ({
        name: item.name,
        value: roundCurrency(item.value)
      }))
    },
    rows,
    loans: loanRows,
    groupBy
  };
};

export const getDividendsReport = async (req, res) => {
  try {
    const dataset = await buildDividendsDataset(req.query || {});
    res.json({ data: dataset, error: null });
  } catch (error) {
    console.error(error);
    res.status(500).json({ data: null, error: 'Erro ao gerar relatório de dividendos' });
  }
};

export const printDividendsReport = async (req, res) => {
  try {
    const dataset = await buildDividendsDataset(req.query || {});

    const doc = {
      content: [
        { text: 'Relatório de Dividendos', style: 'header' },
        { text: `Período: ${req.query.from || '—'} até ${req.query.to || '—'}`, margin: [0, 0, 0, 12] },
        {
          columns: [
            { text: `Total CEOs\n${dataset.summary.totalCEOs.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}` },
            { text: `Total Parceiros\n${dataset.summary.totalParceiros.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}` },
            { text: `Total Geral\n${dataset.summary.totalGeral.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}` }
          ],
          columnGap: 16,
          margin: [0, 0, 0, 16]
        },
        { text: 'CEOs', style: 'subheader' },
        {
          table: {
            headerRows: 1,
            widths: ['*', 'auto'],
            body: [
              ['Nome', 'Valor'],
              ...dataset.ceos.map((ceo) => [ceo.name, ceo.value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })])
            ]
          },
          layout: 'lightHorizontalLines',
          margin: [0, 0, 0, 16]
        },
        { text: 'Parceiros', style: 'subheader' },
        {
          table: {
            headerRows: 1,
            widths: ['*', 'auto'],
            body: [
              ['Nome', 'Valor'],
              ...dataset.partners.map((partner) => [
                partner.name,
                partner.value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
              ])
            ]
          },
          layout: 'lightHorizontalLines'
        }
      ],
      styles: {
        header: { fontSize: 18, bold: true, margin: [0, 0, 0, 12] },
        subheader: { fontSize: 14, bold: true, margin: [0, 12, 0, 6] }
      }
    };

    streamPdf(res, doc, 'relatorio_dividendos.pdf');
  } catch (error) {
    console.error(error);
    res.status(500).json({ data: null, error: 'Erro ao gerar PDF de dividendos' });
  }
};

export const exportDividendsReport = async (req, res) => {
  try {
    const dataset = await buildDividendsDataset(req.query || {});
    const rows = [
      ['Cliente', 'Juros', 'Valor CEOs', 'Valor Parceiros', 'Responsável']
    ];

    dataset.loans.forEach((loan) => {
      rows.push([
        loan.client.name,
        fmtBRL(loan.interestAmount),
        fmtBRL(loan.ceoShare.amount),
        fmtBRL(loan.partnerShare.total),
        loan.responsible?.name ?? '—'
      ]);
    });

    streamCsv(res, 'relatorio_dividendos.csv', rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ data: null, error: 'Erro ao exportar CSV de dividendos' });
  }
};

export const getLoansReport = async (req, res) => {
  try {
    const dataset = await buildLoansDataset(req.query || {});
    res.json({ data: dataset, error: null });
  } catch (error) {
    console.error(error);
    res.status(500).json({ data: null, error: 'Erro ao gerar relatório de empréstimos' });
  }
};

export const printLoansReport = async (req, res) => {
  try {
    const dataset = await buildLoansDataset(req.query || {});

    const doc = {
      content: [
        { text: 'Relatório Geral de Empréstimos', style: 'header' },
        { text: `Período: ${req.query.from || '—'} até ${req.query.to || '—'}`, margin: [0, 0, 0, 12] },
        {
          columns: [
            { text: `Qtd Empréstimos\n${dataset.summary.totalLoans}` },
            { text: `Ticket Médio\n${dataset.summary.ticketMedio.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}` },
            { text: `Total Bruto\n${dataset.summary.totalBruto.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}` },
            { text: `Total Juros\n${dataset.summary.totalJuros.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}` },
            { text: `Total Recebido\n${dataset.summary.totalRecebido.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}` }
          ],
          columnGap: 12,
          margin: [0, 0, 0, 16]
        },
        ...dataset.rows.map((group) => ({
          stack: [
            { text: `${group.label.toUpperCase()}`, style: 'subheader' },
            {
              table: {
                headerRows: 1,
                widths: ['*', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto'],
                body: [
                  [
                    'Cliente',
                    'Observações',
                    'Órgão/Data',
                    'Juros',
                    'Igor',
                    'Rick',
                    'Taxa',
                    'Principal',
                    'Status',
                    'Parceiros',
                    'Responsável'
                  ],
                  ...group.loans.map((loan) => [
                    loan.client.name,
                    loan.observations || '—',
                    `${loan.orgaoLabel} (${loan.paymentDateFormatted})`,
                    loan.interestAmountFormatted,
                    loan.igorShareFormatted,
                    loan.rickShareFormatted,
                    loan.interestPercentFormatted,
                    loan.principalFormatted,
                    loan.status,
                    loan.partnerNames.length ? loan.partnerNames.join(', ') : 'Somente CEO',
                    loan.responsible?.name ?? '—'
                  ])
                ]
              },
              layout: 'lightHorizontalLines'
            }
          ],
          margin: [0, 0, 0, 16]
        }))
      ],
      styles: {
        header: { fontSize: 18, bold: true, margin: [0, 0, 0, 12] },
        subheader: { fontSize: 13, bold: true, margin: [0, 8, 0, 4] }
      }
    };

    streamPdf(res, doc, 'relatorio_emprestimos.pdf');
  } catch (error) {
    console.error(error);
    res.status(500).json({ data: null, error: 'Erro ao gerar PDF de empréstimos' });
  }
};

export const exportLoansReport = async (req, res) => {
  try {
    const dataset = await buildLoansDataset(req.query || {});
    const rows = [
      [
        'Cliente',
        'Observações',
        'Órgão/Data',
        'Juros',
        'Igor',
        'Rick',
        'Taxa',
        'Principal',
        'Status',
        'Parceiros',
        'Responsável'
      ]
    ];

    dataset.loans.forEach((loan) => {
      rows.push([
        loan.client.name,
        loan.observations || '—',
        `${loan.orgaoLabel} (${loan.paymentDateFormatted})`,
        loan.interestAmountFormatted,
        loan.igorShareFormatted,
        loan.rickShareFormatted,
        loan.interestPercentFormatted,
        loan.principalFormatted,
        loan.status,
        loan.partnerNames.length ? loan.partnerNames.join(', ') : 'Somente CEO',
        loan.responsible?.name ?? '—'
      ]);
    });

    streamCsv(res, 'relatorio_emprestimos.csv', rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ data: null, error: 'Erro ao exportar CSV de empréstimos' });
  }
};
