import { fmtBRL, fmtCPF, fmtDateLong, orgaoLabel, shortId, totalExtenso } from '../utils/formatters.js';

export const contractTemplate = ({ loan, client }) => {
  const principal = fmtBRL(loan.principal);
  const total = fmtBRL(loan.totalWithInterest);
  const juros = `${Number(loan.interestPercent).toFixed(2)}%`;
  const payment = fmtDateLong(loan.paymentDate);

  return {
    pageSize: 'A4',
    pageMargins: [48, 64, 48, 64],
    defaultStyle: { fontSize: 12, lineHeight: 1.4 },
    content: [
      { text: 'Banco Amigão', style: 'header', alignment: 'center', margin: [0, 0, 0, 12] },
      { text: 'Declaração de Empréstimo', style: 'title', alignment: 'center', margin: [0, 0, 0, 24] },
      {
        text:
          `Eu, ${client.fullName}, CPF ${fmtCPF(client.cpf)}, RG ${client.rg}, declaro que estou contratando ` +
          `empréstimo no valor de ${principal} junto ao Banco Amigão, com juros de ${juros}, ` +
          `totalizando ${total}, com pagamento em ${payment}. Órgão vinculado: ${orgaoLabel(loan.orgao)}. ` +
          'Estou ciente dos termos desta operação.',
        margin: [0, 0, 0, 24]
      },
      { text: 'Assinatura do Cliente', margin: [0, 24, 0, 8], alignment: 'left' },
      { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 320, y2: 0, lineWidth: 1 }] },
      { text: client.fullName, alignment: 'left', margin: [0, 8, 0, 0] },
      { text: `Data: ${fmtDateLong(new Date())}`, margin: [0, 24, 0, 0] }
    ],
    styles: {
      header: { fontSize: 18, bold: true },
      title: { fontSize: 14, bold: true }
    }
  };
};

export const debtTemplate = ({ loan, client }) => {
  const total = fmtBRL(loan.totalWithInterest);
  const payment = fmtDateLong(loan.paymentDate);
  return {
    pageSize: 'A4',
    pageMargins: [48, 64, 48, 64],
    defaultStyle: { fontSize: 12, lineHeight: 1.4 },
    content: [
      { text: 'Banco Amigão', style: 'header', alignment: 'center', margin: [0, 0, 0, 12] },
      { text: 'Declaração de Dívida', style: 'title', alignment: 'center', margin: [0, 0, 0, 24] },
      {
        text:
          `Eu, ${client.fullName}, CPF ${fmtCPF(client.cpf)}, reconheço a dívida total de ${total} referente ` +
          `ao empréstimo nº ${shortId(loan.id)}, com vencimento em ${payment}. ` +
          'Comprometo-me a quitar o valor na data acordada.',
        margin: [0, 0, 0, 24]
      },
      { text: 'Assinatura do Cliente', margin: [0, 24, 0, 8], alignment: 'left' },
      { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 320, y2: 0, lineWidth: 1 }] },
      { text: client.fullName, alignment: 'left', margin: [0, 8, 0, 0] },
      { text: `Data: ${fmtDateLong(new Date())}`, margin: [0, 24, 0, 0] }
    ],
    styles: {
      header: { fontSize: 18, bold: true },
      title: { fontSize: 14, bold: true }
    }
  };
};

export const docConfissaoDivida = ({ loan, client, creditorName, city, today, witnesses }) => {
  const principal = fmtBRL(loan.principal);
  const total = fmtBRL(loan.totalWithInterest);
  const juros = `${Number(loan.interestPercent).toFixed(0)}%`;
  const venc = fmtDateLong(loan.paymentDate);
  const dataCidade = `${city}, ${fmtDateLong(today)}.`;

  return {
    pageSize: 'A4',
    pageMargins: [48, 56, 48, 56],
    defaultStyle: { fontSize: 11, lineHeight: 1.25 },
    styles: {
      h1: { fontSize: 16, bold: true, alignment: 'center', margin: [0, 0, 0, 8], characterSpacing: 0.5 },
      h2: { fontSize: 13, bold: true, alignment: 'left', margin: [0, 10, 0, 6] },
      label: { bold: true },
      small: { fontSize: 10 },
      signLine: { margin: [0, 24, 0, 0] },
      center: { alignment: 'center' }
    },
    content: [
      { text: 'INSTRUMENTO PARTICULAR DE CONFISSÃO DE DÍVIDA', style: 'h1' },

      { text: 'CREDOR:', style: 'label' },
      { text: `${creditorName}`, margin: [0, 2, 0, 8] },

      { text: 'DEVEDOR(A):', style: 'label' },
      {
        text:
          `${client.fullName}, brasileira(o), inscrita(o) no CPF nº ${fmtCPF(client.cpf)}` +
          (client.rg ? `, RG nº ${client.rg}` : '') +
          (client.residentialAddress ? `, residente à ${client.residentialAddress}.` : '.'),
        margin: [0, 2, 0, 12]
      },

      { text: 'DO VALOR DO DÉBITO', style: 'h2' },
      {
        text:
          `Cláusula 1. O(A) DEVEDOR(A), por este instrumento e melhor forma de direito, ` +
          `confessa e declara dever ao(à) CREDOR(A) a importância de ${principal} (${totalExtenso(
            Number(loan.principal)
          )}).`,
        margin: [0, 0, 0, 8]
      },
      {
        text:
          'Cláusula 1.1. O débito ora confessado tem origem na operação de crédito realizada entre as partes.',
        margin: [0, 0, 0, 12]
      },

      { text: 'DA FORMA DE PAGAMENTO', style: 'h2' },
      {
        text:
          `Cláusula 2. O(A) DEVEDOR(A) compromete-se a pagar o débito na forma ajustada, ` +
          `com incidência de juros de ${juros}, totalizando ${total}, com vencimento em ${venc}.`,
        margin: [0, 0, 0, 8]
      },
      {
        text:
          'Cláusula 2.1. Em caso de inadimplemento, poderá incidir multa compensatória de 10% (dez por cento), ' +
          'atualização monetária e juros de mora de 2% (dois por cento) ao mês, calculados desde o vencimento, ' +
          'sem prejuízo do vencimento antecipado das parcelas vincendas.',
        margin: [0, 0, 0, 12]
      },

      { text: 'DA QUITAÇÃO RECÍPROCA', style: 'h2' },
      {
        text:
          'Cláusula 3. Com a quitação integral, as partes dar-se-ão por plena, total e irrevogavelmente quitadas ' +
          'em relação às obrigações decorrentes deste instrumento.',
        margin: [0, 0, 0, 12]
      },

      { text: 'DISPOSIÇÕES GERAIS', style: 'h2' },
      {
        text:
          'Cláusula 4.1. As partes reconhecem que o presente instrumento constitui título executivo extrajudicial, ' +
          'nos termos do art. 784, III, do Código de Processo Civil.',
        margin: [0, 0, 0, 6]
      },
      {
        text: 'Cláusula 4.2. Este instrumento contém o acordo integral, prevalecendo sobre tratativas anteriores.',
        margin: [0, 0, 0, 6]
      },
      {
        text:
          'Cláusula 4.3. As partes declaram possuir capacidade e legitimidade para a celebração deste instrumento.',
        margin: [0, 0, 0, 12]
      },

      { text: 'DO FORO', style: 'h2' },
      {
        text:
          `Cláusula 5. Fica eleito o foro da Comarca de ${city.toUpperCase()} para dirimir quaisquer questões oriundas deste instrumento, ` +
          'com exclusão de qualquer outro, por mais privilegiado que seja.',
        margin: [0, 0, 0, 16]
      },

      { text: dataCidade, margin: [0, 0, 0, 20] },

      {
        columns: [
          {
            width: '*',
            stack: [
              { text: 'CREDOR:', style: 'label' },
              { text: creditorName, margin: [0, 4, 0, 24] },
              { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 240, y2: 0, lineWidth: 1 }] }
            ]
          },
          {
            width: '*',
            stack: [
              { text: 'DEVEDOR(A):', style: 'label' },
              { text: `${client.fullName}`, margin: [0, 4, 0, 24] },
              { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 240, y2: 0, lineWidth: 1 }] }
            ]
          }
        ],
        columnGap: 24
      },

      { text: 'TESTEMUNHAS:', style: 'label', margin: [0, 16, 0, 8] },
      ...[0, 1].map((i) => {
        const w = witnesses?.[i];
        const nome = w?.name || '________________________________________';
        const cpf = w?.cpf || '___.___.___-__';
        return {
          margin: [0, 0, 0, 10],
          stack: [
            { text: `Nome: ${(w?.name ? w.name : nome).toUpperCase()}`, bold: true },
            { text: `CPF nº: ${fmtCPF(cpf)}` }
          ]
        };
      })
    ]
  };
};

export const docNotaPromissoria = ({ loan, client, creditorName, city }) => {
  const venc = fmtDateLong(loan.paymentDate);
  const total = fmtBRL(loan.totalWithInterest);
  const idCurto = shortId(loan.id);

  return {
    pageSize: 'A4',
    pageMargins: [56, 64, 56, 64],
    defaultStyle: { fontSize: 12, lineHeight: 1.3 },
    styles: {
      title: { fontSize: 16, bold: true, alignment: 'center', margin: [0, 0, 0, 24], characterSpacing: 2 },
      label: { bold: true, margin: [0, 12, 0, 4] },
      center: { alignment: 'center' }
    },
    content: [
      { text: 'NOTA PROMISSÓRIA', style: 'title' },
      {
        columns: [
          { width: '*', text: `Vencimento: ${venc}` },
          { width: 'auto', text: `Valor: ${total}` }
        ],
        margin: [0, 0, 0, 16]
      },
      {
        text:
          `Aos ${venc}, pagarei por esta única via de NOTA PROMISSÓRIA a ${creditorName}, ` +
          `à sua ordem, a quantia de ${total.toUpperCase ? total.toUpperCase() : total} ` +
          `(${totalExtenso(Number(loan.totalWithInterest))}), em moeda corrente nacional. ` +
          `Pagável em: ${city}, ${city === 'Manaus' ? 'Amazonas (AM)' : ''}.`,
        margin: [0, 0, 0, 24]
      },
      { text: 'EMITENTE:', style: 'label' },
      { text: `Nome: ${client.fullName.toUpperCase()}`, bold: true },
      { text: `CPF: ${fmtCPF(client.cpf)}` },
      { text: `ENDEREÇO: ${client.residentialAddress || client.workAddress || ''}`, margin: [0, 0, 0, 24] },
      { canvas: [{ type: 'line', x1: 120, y1: 0, x2: 420, y2: 0, lineWidth: 1 }], margin: [0, 40, 0, 6] },
      { text: client.fullName.toUpperCase(), style: 'center' },
      { text: `Empréstimo nº ${idCurto}`, margin: [0, 24, 0, 0], style: 'center' }
    ]
  };
};
