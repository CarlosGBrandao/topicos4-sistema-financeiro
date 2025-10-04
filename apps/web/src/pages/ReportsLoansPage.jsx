import { useEffect, useMemo, useState } from 'react';
import DatePicker from 'react-datepicker';
import Select from 'react-select';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, Printer } from 'lucide-react';
import { ptBR } from 'date-fns/locale';
import { registerLocale } from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { fetchPartners } from '../services/partners.js';
import { fetchCeos } from '../services/users.js';
import {
  exportLoansCsv,
  fetchLoansReport,
  printLoansReport
} from '../services/reports.js';
import { useToast } from '../components/ToastProvider.jsx';
import StatCard from '../components/StatCard.jsx';
import { fmtCurrency } from '../utils/formatters.js';

registerLocale('ptBR', ptBR);

const orgaoOptions = [
  { value: 'ORGAO_1', label: 'Órgão 1' },
  { value: 'ORGAO_2', label: 'Órgão 2' },
  { value: 'ORGAO_3', label: 'Órgão 3' },
  { value: 'ORGAO_4', label: 'Órgão 4' }
];

const statusOptions = [
  { value: 'PENDENTE', label: 'Pendente' },
  { value: 'EM_ANDAMENTO', label: 'Em andamento' },
  { value: 'CONCLUIDO', label: 'Concluído' }
];

const originOptions = [
  { value: 'INDICACAO', label: 'Indicação' },
  { value: 'FACEBOOK', label: 'Facebook' },
  { value: 'INSTAGRAM', label: 'Instagram' },
  { value: 'OUTROS', label: 'Outros' }
];

const buildParams = (filters) => ({
  from: filters.from ? filters.from.toISOString() : undefined,
  to: filters.to ? filters.to.toISOString() : undefined,
  orgao: filters.orgao?.value,
  partnerId: filters.partner?.value,
  status: filters.status?.value,
  origin: filters.origin?.value,
  receiverId: filters.receiver?.value,
  groupBy: filters.groupBy
});

export default function ReportsLoansPage() {
  const { addToast } = useToast();
  const [partners, setPartners] = useState([]);
  const [ceos, setCeos] = useState([]);
  const [filters, setFilters] = useState({
    from: null,
    to: null,
    orgao: null,
    partner: null,
    status: null,
    origin: null,
    receiver: null,
    groupBy: 'day'
  });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  const partnerOptions = useMemo(
    () => partners.map((partner) => ({ value: partner.id, label: partner.name })),
    [partners]
  );
  const ceoOptions = useMemo(() => ceos.map((ceo) => ({ value: ceo.id, label: ceo.name })), [ceos]);

  const loadMetadata = async () => {
    try {
      const [partnersResponse, ceosResponse] = await Promise.all([fetchPartners(), fetchCeos()]);
      setPartners(partnersResponse);
      setCeos(ceosResponse);
    } catch (error) {
      addToast({ type: 'error', message: 'Não foi possível carregar opções de filtros.' });
    }
  };

  useEffect(() => {
    loadMetadata();
  }, []);

  useEffect(() => {
    let active = true;
    const run = async () => {
      setLoading(true);
      try {
        const params = buildParams(filters);
        const response = await fetchLoansReport(params);
        if (active) {
          setData(response);
        }
      } catch (error) {
        if (active) {
          addToast({ type: 'error', message: 'Falha ao carregar relatório de empréstimos.' });
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };
    run();
    return () => {
      active = false;
    };
  }, [filters, addToast]);

  const handlePrint = async () => {
    try {
      await printLoansReport(buildParams(filters));
    } catch (error) {
      addToast({ type: 'error', message: 'Falha ao gerar PDF.' });
    }
  };

  const handleExport = async () => {
    try {
      await exportLoansCsv(buildParams(filters));
    } catch (error) {
      addToast({ type: 'error', message: 'Falha ao exportar CSV.' });
    }
  };

  const renderChart = (items, color) => {
    if (!items || items.length === 0) {
      return (
        <div className="flex h-48 items-center justify-center text-sm text-slate-400">
          Sem dados para exibir.
        </div>
      );
    }

    return (
      <ResponsiveContainer width="100%" height={240}>
        <BarChart data={items}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="name" stroke="#64748b" />
          <YAxis stroke="#64748b" tickFormatter={(value) => fmtCurrency(value)} width={120} />
          <Tooltip
            formatter={(value) => fmtCurrency(value)}
            labelStyle={{ color: '#475569', fontWeight: 600 }}
            cursor={{ fill: 'rgba(148, 163, 184, 0.15)' }}
          />
          <Bar dataKey="value" fill={color} radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-800">Relatório Geral de Empréstimos</h1>
          <p className="text-sm text-slate-500">Analise o desempenho da carteira por período, responsável e origem.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={handlePrint}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100"
          >
            <Printer className="h-4 w-4" /> Imprimir
          </button>
          <button
            onClick={handleExport}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-dark"
          >
            <Download className="h-4 w-4" /> Exportar CSV
          </button>
        </div>
      </div>

      <div className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:grid-cols-4 xl:grid-cols-6">
        <DatePicker
          selected={filters.from}
          onChange={(date) => setFilters((prev) => ({ ...prev, from: date }))}
          placeholderText="Data inicial"
          locale="ptBR"
          dateFormat="dd/MM/yyyy"
          className="rounded-xl ring-1 ring-slate-200 px-3 py-2 text-sm text-slate-700 focus:ring-2 focus:ring-primary focus:outline-none"
        />
        <DatePicker
          selected={filters.to}
          onChange={(date) => setFilters((prev) => ({ ...prev, to: date }))}
          placeholderText="Data final"
          locale="ptBR"
          dateFormat="dd/MM/yyyy"
          className="rounded-xl ring-1 ring-slate-200 px-3 py-2 text-sm text-slate-700 focus:ring-2 focus:ring-primary focus:outline-none"
        />
        <Select
          placeholder="Órgão"
          value={filters.orgao}
          onChange={(selected) => setFilters((prev) => ({ ...prev, orgao: selected }))}
          options={orgaoOptions}
        />
        <Select
          placeholder="Parceiro"
          value={filters.partner}
          onChange={(selected) => setFilters((prev) => ({ ...prev, partner: selected }))}
          options={partnerOptions}
        />
        <Select
          placeholder="Status"
          value={filters.status}
          onChange={(selected) => setFilters((prev) => ({ ...prev, status: selected }))}
          options={statusOptions}
        />
        <Select
          placeholder="Origem"
          value={filters.origin}
          onChange={(selected) => setFilters((prev) => ({ ...prev, origin: selected }))}
          options={originOptions}
        />
        <Select
          placeholder="Responsável"
          value={filters.receiver}
          onChange={(selected) => setFilters((prev) => ({ ...prev, receiver: selected }))}
          options={ceoOptions}
        />
        <div className="flex items-center gap-3 rounded-xl bg-slate-50/80 px-4 py-2 text-sm text-slate-600">
          <span className="font-semibold text-slate-700">Agrupar por:</span>
          <label className="flex items-center gap-1">
            <input
              type="radio"
              name="groupBy"
              value="day"
              checked={filters.groupBy === 'day'}
              onChange={(event) => setFilters((prev) => ({ ...prev, groupBy: event.target.value }))}
            />
            <span>Dia</span>
          </label>
          <label className="flex items-center gap-1">
            <input
              type="radio"
              name="groupBy"
              value="month"
              checked={filters.groupBy === 'month'}
              onChange={(event) => setFilters((prev) => ({ ...prev, groupBy: event.target.value }))}
            />
            <span>Mês</span>
          </label>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
          Carregando relatório...
        </div>
      ) : !data ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
          Nenhum dado disponível para o período selecionado.
        </div>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-5">
            <StatCard label="Nº de empréstimos" value={data.summary.totalLoans} />
            <StatCard label="Ticket médio" value={fmtCurrency(data.summary.ticketMedio || 0)} />
            <StatCard label="Total bruto" value={fmtCurrency(data.summary.totalBruto || 0)} />
            <StatCard label="Total de juros" value={fmtCurrency(data.summary.totalJuros || 0)} />
            <StatCard label="Total recebido" value={fmtCurrency(data.summary.totalRecebido || 0)} />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Receita por parceiro</h2>
              {renderChart(data.breakdowns.partners, '#2563eb')}
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Receita por órgão</h2>
              {renderChart(data.breakdowns.orgaos, '#0ea5e9')}
            </div>
          </div>

          <div className="space-y-4">
            {data.rows.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
                Nenhum agrupamento encontrado.
              </div>
            ) : (
              data.rows.map((group) => (
                <details key={group.label} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-700">
                    <span>{group.label}</span>
                    <div className="flex items-center gap-4 text-xs font-medium text-slate-500">
                      <span>Principal: {fmtCurrency(group.totalPrincipal)}</span>
                      <span>Juros: {fmtCurrency(group.totalInterest)}</span>
                      <span>Total: {fmtCurrency(group.totalWithInterest)}</span>
                    </div>
                  </summary>
                  <div className="overflow-x-auto px-4 py-4">
                    <table className="min-w-full text-sm">
                      <thead className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="px-3 py-2">Cliente</th>
                          <th className="px-3 py-2">Observações</th>
                          <th className="px-3 py-2">Órgão</th>
                          <th className="px-3 py-2 text-right">Juros</th>
                          <th className="px-3 py-2 text-right">Igor</th>
                          <th className="px-3 py-2 text-right">Rick</th>
                          <th className="px-3 py-2 text-right">Taxa</th>
                          <th className="px-3 py-2 text-right">Principal</th>
                          <th className="px-3 py-2">Status</th>
                          <th className="px-3 py-2">Parceiros</th>
                          <th className="px-3 py-2">Responsável</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {group.loans.map((loan) => (
                          <tr key={loan.id}>
                            <td className="px-3 py-2 text-slate-700">
                              <div className="font-semibold text-slate-800">{loan.client.name}</div>
                              <div className="text-xs text-slate-400">CPF {loan.client.cpf}</div>
                            </td>
                            <td className="px-3 py-2 text-xs text-slate-500">{loan.observations || '—'}</td>
                            <td className="px-3 py-2 text-slate-600">
                              <div>{loan.orgaoLabel}</div>
                              <div className="text-xs text-slate-400">{loan.paymentDateFormatted}</div>
                            </td>
                            <td className="px-3 py-2 text-right font-semibold text-slate-800">
                              {fmtCurrency(loan.interestAmount)}
                            </td>
                            <td className="px-3 py-2 text-right text-slate-600">{fmtCurrency(loan.igorShare)}</td>
                            <td className="px-3 py-2 text-right text-slate-600">{fmtCurrency(loan.rickShare)}</td>
                            <td className="px-3 py-2 text-right text-slate-600">
                              {Number(loan.interestPercent || 0).toLocaleString('pt-BR', {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2
                              })}
                              %
                            </td>
                            <td className="px-3 py-2 text-right font-semibold text-slate-800">
                              {fmtCurrency(loan.principal)}
                            </td>
                            <td className="px-3 py-2 text-xs font-semibold text-slate-600">{loan.status}</td>
                            <td className="px-3 py-2 text-xs text-slate-500">
                              {loan.partnerNames.length ? loan.partnerNames.join(', ') : 'Somente CEO'}
                            </td>
                            <td className="px-3 py-2 text-xs text-slate-500">{loan.responsible?.name ?? '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}
