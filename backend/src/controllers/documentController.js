const url = require('url');
const { sendError } = require('../utils/response');
const { findLoanById } = require('../services/loanService');

const formatCurrency = (value) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value || 0));

const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('pt-BR').format(date);
};

const wrapText = (text, maxChars = 90) => {
  const words = String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
  if (!words.length) return [''];
  const lines = [];
  let current = '';
  words.forEach((word) => {
    if ((current + ' ' + word).trim().length > maxChars) {
      if (current) lines.push(current.trim());
      current = word;
    } else {
      current = `${current} ${word}`.trim();
    }
  });
  if (current) lines.push(current.trim());
  return lines.length ? lines : [''];
};

const escapePdfText = (text) => String(text || '').replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

const createPdfBuffer = ({ title, lines }) => {
  const contentSegments = [];
  const addTextLine = ({ text, y, fontSize }) => {
    contentSegments.push(
      `BT\n/F1 ${fontSize} Tf\n1 0 0 1 72 ${y.toFixed(2)} Tm\n(${escapePdfText(text)}) Tj\nET\n`,
    );
  };

  let cursorY = 760;
  addTextLine({ text: title, y: cursorY, fontSize: 20 });
  cursorY -= 28;

  lines.forEach((line) => {
    if (line.type === 'spacer') {
      cursorY -= line.size || 18;
      return;
    }
    const fontSize = line.fontSize || 12;
    const maxChars = line.maxChars || 88;
    const spacing = line.spacing || 16;
    if (line.type === 'bullet') {
      const wrapped = wrapText(line.text, maxChars - 4);
      wrapped.forEach((chunk, index) => {
        const prefix = index === 0 ? '• ' : '   ';
        addTextLine({ text: `${prefix}${chunk}`, y: cursorY, fontSize });
        cursorY -= spacing;
      });
      cursorY -= 4;
      return;
    }
    if (line.type === 'label-value') {
      addTextLine({ text: `${line.label}: ${line.value}`, y: cursorY, fontSize });
      cursorY -= spacing;
      return;
    }
    const wrapped = wrapText(line.text, maxChars);
    wrapped.forEach((chunk) => {
      addTextLine({ text: chunk, y: cursorY, fontSize });
      cursorY -= spacing;
    });
    cursorY -= 6;
  });

  const content = contentSegments.join('');
  const contentLength = Buffer.byteLength(content, 'binary');

  const objects = [];
  const addObject = (object) => {
    objects.push(object.endsWith('\n') ? object : `${object}\n`);
  };

  addObject('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  addObject('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  addObject(
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
  );
  addObject(`4 0 obj\n<< /Length ${contentLength} >>\nstream\n${content}endstream\nendobj\n`);
  addObject('5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');

  const header = '%PDF-1.4\n';
  let body = '';
  const offsets = [];
  let cursor = Buffer.byteLength(header, 'binary');
  objects.forEach((object) => {
    offsets.push(cursor);
    body += object;
    cursor += Buffer.byteLength(object, 'binary');
  });

  const xrefOffset = cursor;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((offset) => {
    xref += `${offset.toString().padStart(10, '0')} 00000 n \n`;
  });
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  const pdfString = header + body + xref + trailer;
  return Buffer.from(pdfString, 'binary');
};

const describeAddress = (address = {}) => {
  const primaryParts = [];
  const streetNumber = [address.street, address.number].filter(Boolean).join(', ');
  if (streetNumber) primaryParts.push(streetNumber);
  if (address.neighborhood) primaryParts.push(address.neighborhood);
  if (address.complement) primaryParts.push(address.complement);
  const cityState = [address.city, address.state].filter(Boolean).join('/');
  const main = primaryParts.join(' - ');
  let result = main;
  if (cityState) {
    result = result ? `${result} | ${cityState}` : cityState;
  }
  if (address.zipCode) {
    result = result ? `${result} • CEP ${address.zipCode}` : `CEP ${address.zipCode}`;
  }
  return result || 'Não informado';
};

const sendPdf = (res, filename, payload) => {
  const buffer = createPdfBuffer(payload);
  res.writeHead(200, {
    'Content-Type': 'application/pdf',
    'Content-Disposition': `attachment; filename="${filename}"`,
    'Content-Length': buffer.length,
  });
  res.end(buffer);
};

const declaration = async (req, res) => {
  const { query } = url.parse(req.url, true);
  const id = query?.id;
  if (!id) {
    sendError(res, 400, 'Identificador do empréstimo não informado.');
    return;
  }
  const loan = await findLoanById(id);
  if (!loan) {
    sendError(res, 404, 'Empréstimo não encontrado.');
    return;
  }
  const adminName = req.auth?.user?.name || 'Administrador';
  const lines = [
    {
      type: 'paragraph',
      text: `Declaramos, para os devidos fins, que ${loan.fullName}, inscrito no CPF ${loan.cpf} e RG ${loan.rg}, contraiu dívida junto a ${adminName} no valor principal de ${formatCurrency(
        loan.loanAmount,
      )}, firmada em ${formatDate(loan.createdAt)}.`,
    },
    {
      type: 'paragraph',
      text: `O valor total a ser quitado é de ${formatCurrency(loan.totalAmount)}, contemplando o acréscimo contratual de 30%. A quitação está prevista para ${formatDate(loan.paymentDate)}.`,
    },
  ];
  if (loan.partners?.length) {
    lines.push({ type: 'spacer', size: 10 });
    lines.push({ type: 'paragraph', text: 'Parceiros envolvidos:' });
    loan.partners.forEach((partner) => {
      lines.push({ type: 'bullet', text: `${partner.name} — cota de ${formatCurrency(partner.share)}` });
    });
  }
  if (loan.address?.street) {
    lines.push({ type: 'spacer', size: 10 });
    lines.push({ type: 'paragraph', text: `Endereço informado: ${describeAddress(loan.address)}.` });
  }
  lines.push({ type: 'spacer', size: 16 });
  lines.push({ type: 'paragraph', text: `Emitido em ${formatDate(new Date())}.` });
  lines.push({ type: 'spacer', size: 60 });
  lines.push({ type: 'paragraph', text: '______________________________' });
  lines.push({ type: 'paragraph', text: `${adminName}` });
  lines.push({ type: 'paragraph', text: 'Responsável pelo credenciamento' });

  sendPdf(res, `declaracao-divida-${loan.id}.pdf`, { title: 'Declaração de Dívida', lines });
};

const contract = async (req, res) => {
  const { query } = url.parse(req.url, true);
  const id = query?.id;
  if (!id) {
    sendError(res, 400, 'Identificador do empréstimo não informado.');
    return;
  }
  const loan = await findLoanById(id);
  if (!loan) {
    sendError(res, 404, 'Empréstimo não encontrado.');
    return;
  }
  const adminName = req.auth?.user?.name || 'Administrador';
  const lines = [
    {
      type: 'paragraph',
      text: `${adminName}, doravante denominado CONTRATANTE, e ${loan.fullName}, CPF ${loan.cpf}, RG ${loan.rg}, doravante denominado CONTRATADO, firmam o presente contrato de empréstimo.`,
    },
    {
      type: 'paragraph',
      text: `Cláusula 1ª — O CONTRATANTE concede ao CONTRATADO o valor de ${formatCurrency(loan.loanAmount)} em ${formatDate(
        loan.createdAt,
      )}, com retorno total de ${formatCurrency(loan.totalAmount)}.`,
    },
    {
      type: 'paragraph',
      text: `Cláusula 2ª — O pagamento deverá ocorrer até ${formatDate(
        loan.paymentDate,
      )}, incidindo multa de 2% e juros de 1% ao mês em caso de atraso.`,
    },
  ];
  if (loan.partners?.length) {
    lines.push({ type: 'paragraph', text: 'Cláusula 3ª — Participação dos parceiros:' });
    loan.partners.forEach((partner) => {
      lines.push({ type: 'bullet', text: `${partner.name} — participação de ${formatCurrency(partner.share)}` });
    });
    lines.push({ type: 'bullet', text: `Patrão (${adminName}) — participação de ${formatCurrency(loan.adminShare)}` });
  } else {
    lines.push({
      type: 'paragraph',
      text: `Cláusula 3ª — A totalidade do lucro (${formatCurrency(loan.profitAmount)}) é destinada ao Patrão (${adminName}).`,
    });
  }
  if (loan.address?.street) {
    lines.push({ type: 'paragraph', text: `Cláusula 4ª — Endereço do CONTRATADO: ${describeAddress(loan.address)}.` });
  }
  lines.push({
    type: 'paragraph',
    text: 'Cláusula 5ª — O CONTRATADO declara estar ciente e de acordo com todas as condições aqui descritas.',
  });
  lines.push({ type: 'spacer', size: 30 });
  lines.push({ type: 'paragraph', text: `Data: ${formatDate(new Date())}` });
  lines.push({ type: 'spacer', size: 40 });
  lines.push({ type: 'paragraph', text: '______________________________' });
  lines.push({ type: 'paragraph', text: `${adminName}` });
  lines.push({ type: 'paragraph', text: 'Contratante' });
  lines.push({ type: 'spacer', size: 24 });
  lines.push({ type: 'paragraph', text: '______________________________' });
  lines.push({ type: 'paragraph', text: `${loan.fullName}` });
  lines.push({ type: 'paragraph', text: 'Contratado(a)' });
  if (loan.partners?.length) {
    lines.push({ type: 'spacer', size: 16 });
    lines.push({ type: 'paragraph', text: 'Testemunhas:' });
    loan.partners.forEach((partner) => {
      lines.push({ type: 'bullet', text: partner.name });
    });
  }

  sendPdf(res, `contrato-emprestimo-${loan.id}.pdf`, { title: 'Contrato de Empréstimo', lines });
};

module.exports = {
  declaration,
  contract,
};
