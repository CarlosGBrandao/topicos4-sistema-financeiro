import { format, formatDistanceToNow } from 'date-fns';
import ptBR from 'date-fns/locale/pt-BR/index.js';

export const fmtCurrency = (value) =>
  Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const fmtDate = (value) =>
  value ? format(new Date(value), 'dd/MM/yyyy', { locale: ptBR }) : '';

export const fmtDateDistance = (value) =>
  value ? formatDistanceToNow(new Date(value), { locale: ptBR, addSuffix: true }) : '';

export const statusBadge = {
  PENDENTE: { label: 'Pendente', color: 'bg-amber-100 text-amber-700' },
  EM_ANDAMENTO: { label: 'Em andamento', color: 'bg-blue-100 text-blue-700' },
  CONCLUIDO: { label: 'Concluído', color: 'bg-emerald-100 text-emerald-700' },
  CANCELADO: { label: 'Cancelado', color: 'bg-slate-200 text-slate-700' }
};

export const overdueBadge = (overdue) =>
  overdue
    ? { label: 'Em atraso', color: 'bg-rose-100 text-rose-700' }
    : { label: 'Em dia', color: 'bg-emerald-100 text-emerald-700' };

export const orgaoLabel = {
  ORGAO_1: 'Órgão 1',
  ORGAO_2: 'Órgão 2',
  ORGAO_3: 'Órgão 3',
  ORGAO_4: 'Órgão 4'
};
