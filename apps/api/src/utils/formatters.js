import { format, parseISO } from 'date-fns';
import ptBR from 'date-fns/locale/pt-BR/index.js';

const ORGAO_LABELS = {
  ORGAO_1: 'Órgão 1',
  ORGAO_2: 'Órgão 2',
  ORGAO_3: 'Órgão 3',
  ORGAO_4: 'Órgão 4'
};

export const fmtBRL = (value) => {
  if (value === null || value === undefined) return 'R$ 0,00';
  const numberValue = typeof value === 'number' ? value : Number(value);
  return numberValue.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  });
};

export const fmtCPF = (value) => {
  if (!value) return '';
  const digits = value.replace(/\D/g, '').padStart(11, '0').slice(-11);
  return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
};

export const shortId = (id) => {
  if (!id) return '';
  return id.substring(0, 8);
};

export const fmtDateLong = (date) => {
  if (!date) return '';
  const dt = typeof date === 'string' ? parseISO(date) : date;
  return format(dt, "d 'de' MMMM 'de' yyyy", { locale: ptBR });
};

export const fmtDate = (date) => {
  if (!date) return '';
  const dt = typeof date === 'string' ? parseISO(date) : date;
  return format(dt, 'dd/MM/yyyy');
};

export const orgaoLabel = (orgao) => ORGAO_LABELS[orgao] || orgao;

const UNIDADES = [
  '',
  'um',
  'dois',
  'três',
  'quatro',
  'cinco',
  'seis',
  'sete',
  'oito',
  'nove',
  'dez',
  'onze',
  'doze',
  'treze',
  'quatorze',
  'quinze',
  'dezesseis',
  'dezessete',
  'dezoito',
  'dezenove'
];

const DEZENAS = [
  '',
  '',
  'vinte',
  'trinta',
  'quarenta',
  'cinquenta',
  'sessenta',
  'setenta',
  'oitenta',
  'noventa'
];

const CENTENAS = [
  '',
  'cento',
  'duzentos',
  'trezentos',
  'quatrocentos',
  'quinhentos',
  'seiscentos',
  'setecentos',
  'oitocentos',
  'novecentos'
];

const MILHAR = [
  '',
  'mil',
  'milhão',
  'bilhão'
];

const pluralize = (word, value) => {
  if (value === 1) return word;
  if (word === 'milhão') return 'milhões';
  if (word === 'bilhão') return 'bilhões';
  return word;
};

const centenasPorExtenso = (n) => {
  if (n === 0) return '';
  if (n === 100) return 'cem';
  const centena = Math.floor(n / 100);
  const dezena = n % 100;
  const unidade = n % 10;

  const partes = [];
  if (centena > 0) partes.push(CENTENAS[centena]);
  if (dezena > 0) {
    if (dezena < 20) {
      partes.push(UNIDADES[dezena]);
    } else {
      const dez = Math.floor(dezena / 10);
      const uni = unidade;
      if (uni === 0) {
        partes.push(DEZENAS[dez]);
      } else {
        partes.push(`${DEZENAS[dez]} e ${UNIDADES[uni]}`);
      }
    }
  }

  return partes.join(' e ');
};

export const totalExtenso = (value) => {
  if (value === 0) return 'zero real';
  const numberValue = Number(value);
  const inteiro = Math.floor(numberValue);
  const centavos = Math.round((numberValue - inteiro) * 100);

  const grupos = [];
  let resto = inteiro;
  let grupoIndex = 0;
  while (resto > 0) {
    const grupo = resto % 1000;
    if (grupo > 0) {
      const extenso = centenasPorExtenso(grupo);
      const sufixo = MILHAR[grupoIndex];
      grupos.unshift(
        [
          extenso,
          sufixo ? pluralize(sufixo, grupo) : ''
        ]
          .filter(Boolean)
          .join(' ')
      );
    }
    resto = Math.floor(resto / 1000);
    grupoIndex += 1;
  }

  const reaisExtenso = grupos.join(' e ');
  const reaisLabel = inteiro === 1 ? 'real' : 'reais';

  if (centavos === 0) {
    return `${reaisExtenso} ${reaisLabel}`;
  }
  const centavosExtenso = centenasPorExtenso(centavos);
  const centavosLabel = centavos === 1 ? 'centavo' : 'centavos';
  return `${reaisExtenso} ${reaisLabel} e ${centavosExtenso} ${centavosLabel}`;
};

export const parseWitnesses = (raw) => {
  if (!raw) return null;
  try {
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return null;
    return arr.map((w) => ({
      name: w?.name ? String(w.name) : undefined,
      cpf: w?.cpf ? String(w.cpf) : undefined
    }));
  } catch (error) {
    return null;
  }
};

export const slug = (value) =>
  value
    ?.normalize('NFD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase() || 'documento';
