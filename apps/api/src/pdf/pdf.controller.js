import PdfPrinter from 'pdfmake';
import prisma from '../lib/prisma.js';
import { getPdfFonts } from './fonts.js';
import {
  contractTemplate,
  debtTemplate,
  docConfissaoDivida,
  docNotaPromissoria
} from './templates.js';
import { parseWitnesses, shortId, slug } from '../utils/formatters.js';

const loadLoan = async (id) => {
  return prisma.loan.findUnique({
    where: { id },
    include: {
      client: true,
      loanPartners: {
        include: {
          partner: true
        }
      }
    }
  });
};

const streamPdf = (res, docDefinition, filename) => {
  const printer = new PdfPrinter(getPdfFonts());
  const pdfDoc = printer.createPdfKitDocument(docDefinition);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename=${filename}`);
  pdfDoc.pipe(res);
  pdfDoc.end();
};

export const getLoanContract = async (req, res) => {
  try {
    const loan = await loadLoan(req.params.id);
    if (!loan) return res.status(404).json({ data: null, error: 'Empréstimo não encontrado' });
    const doc = contractTemplate({ loan, client: loan.client });
    const filename = `contrato_${slug(loan.client.fullName)}_${shortId(loan.id)}.pdf`;
    streamPdf(res, doc, filename);
  } catch (error) {
    console.error(error);
    res.status(500).json({ data: null, error: 'Erro ao gerar PDF' });
  }
};

export const getLoanDebt = async (req, res) => {
  try {
    const loan = await loadLoan(req.params.id);
    if (!loan) return res.status(404).json({ data: null, error: 'Empréstimo não encontrado' });
    const doc = debtTemplate({ loan, client: loan.client });
    const filename = `declaracao_divida_${slug(loan.client.fullName)}_${shortId(loan.id)}.pdf`;
    streamPdf(res, doc, filename);
  } catch (error) {
    console.error(error);
    res.status(500).json({ data: null, error: 'Erro ao gerar PDF' });
  }
};

export const getConfissaoDivida = async (req, res) => {
  try {
    const loan = await loadLoan(req.params.id);
    if (!loan) return res.status(404).json({ data: null, error: 'Empréstimo não encontrado' });
    const creditorBase = process.env.CREDITOR_NAME || 'Banco Amigão';
    const partnerNames = loan.loanPartners.map((lp) => lp.partner.name).join(', ');
    const creditorName =
      loan.creditorDisplayName || `${creditorBase}${partnerNames ? ` (CEO: ${req.user.name}; Parceiros: ${partnerNames})` : ''}`;
    const witnesses = parseWitnesses(req.query.witnesses);
    const doc = docConfissaoDivida({
      loan,
      client: loan.client,
      creditorName,
      city: process.env.DOCUMENT_CITY || 'Manaus',
      today: new Date(),
      witnesses
    });
    const filename = `confissao_divida_${slug(loan.client.fullName)}_${shortId(loan.id)}.pdf`;
    streamPdf(res, doc, filename);
  } catch (error) {
    console.error(error);
    res.status(500).json({ data: null, error: 'Erro ao gerar PDF' });
  }
};

export const getNotaPromissoria = async (req, res) => {
  try {
    const loan = await loadLoan(req.params.id);
    if (!loan) return res.status(404).json({ data: null, error: 'Empréstimo não encontrado' });
    const creditorName = loan.creditorDisplayName || process.env.CREDITOR_NAME || 'Banco Amigão';
    const doc = docNotaPromissoria({
      loan,
      client: loan.client,
      creditorName,
      city: process.env.DOCUMENT_CITY || 'Manaus'
    });
    const filename = `nota_promissoria_${slug(loan.client.fullName)}_${shortId(loan.id)}.pdf`;
    streamPdf(res, doc, filename);
  } catch (error) {
    console.error(error);
    res.status(500).json({ data: null, error: 'Erro ao gerar PDF' });
  }
};
