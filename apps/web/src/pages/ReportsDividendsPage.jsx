import { useEffect, useMemo, useState } from 'react';
import DatePicker from 'react-datepicker';
import Select from 'react-select';
import { Download, Printer } from 'lucide-react';
import { ptBR } from 'date-fns/locale';
import { registerLocale } from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { fetchPartners } from '../services/partners.js';
import { fetchCeos } from '../services/users.js';
import {
  exportDividendsCsv,
  fetchDividendsReport,
  printDividendsReport
} from '../services/reports.js';
import { useToast } from '../components/ToastProvider.jsx';
import StatCard from '../components/StatCard.jsx';
import { fmtCurrency, fmtDate } from '../utils/formatters.js';

registerLocale('ptBR', ptBR);

const buildParams = (filters) => ({
  from: filters.from ? filters.from.toISOString() : undefined,
  to: filters.to ? filters.to.toISOString() : undefined,
  partnerId: filters.partners.length ? filters.partners.map((partner) => partner.value) : undefined,
  receiverId: filters.receivers.length ? filters.receivers.map((receiver) => receiver.value) : undefined
});

export default function ReportsDividendsPage() {
  const { addToast } = useToast();
  const [partners, setPartners] = useState([]);
  const [ceos, setCeos] = useState([]);
  const [filters, setFilters] = useState({ from: null, to: null, partners: [], receivers: [] });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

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
        const response = await fetchDividendsReport(params);
        if (active) {
          setData(response);
        }
      } catch (error) {
        if (active) {
          addToast({ type: 'error', message: 'Falha ao carregar relatório de dividendos.' });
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
      await printDividendsReport(buildParams(filters));
    } catch (error) {
      addToast({ type: 'error', message: 'Falha ao gerar PDF.' });
    }
  };

  const handleExport = async () => {
    try {
      await exportDividendsCsv(buildParams(filters));
    } catch (error) {
      addToast({ type: 'error', message: 'Falha ao exportar CSV.' });
    }
  };

  const partnerOptions = useMemo(
    () => partners.map((partner) => ({ value: partner.id, label: partner.name })),
    [partners]
  );
  const ceoOptions = useMemo(() => ceos.map((ceo) => ({ value: ceo.id, label: ceo.name })), [ceos]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-800">Relatório de Dividendos</h1>
          <p className="text-sm text-slate-500">Visualize a distribuição de lucros entre CEOs e parceiros.</p>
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

      <div className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:grid-cols-5">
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
          isMulti
          placeholder="Parceiros"
          value={filters.partners}
          onChange={(selected) => setFilters((prev) => ({ ...prev, partners: selected || [] }))}
          options={partnerOptions}
          className="lg:col-span-2"
        />
        <Select
          isMulti
          placeholder="Responsável (CEO)"
          value={filters.receivers}
          onChange={(selected) => setFilters((prev) => ({ ...prev, receivers: selected || [] }))}
          options={ceoOptions}
        />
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
          <div className="grid gap-4 lg:grid-cols-3">
            <StatCard label="Total CEOs" value={fmtCurrency(data.summary.totalCEOs || 0)} />
            <StatCard label="Total Parceiros" value={fmtCurrency(data.summary.totalParceiros || 0)} />
            <StatCard label="Total Geral" value={fmtCurrency(data.summary.totalGeral || 0)} />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">CEOs</h2>
              <table className="min-w-full text-sm">
                <thead className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Nome</th>
                    <th className="px-3 py-2 text-right">Valor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.ceos.length === 0 ? (
                    <tr>
                      <td colSpan={2} className="px-3 py-4 text-center text-sm text-slate-400">
                        Nenhum CEO encontrado no período.
                      </td>
                    </tr>
                  ) : (
                    data.ceos.map((ceo) => (
                      <tr key={ceo.name}>
                        <td className="px-3 py-2 text-slate-700">{ceo.name}</td>
                        <td className="px-3 py-2 text-right font-semibold text-slate-800">
                          {fmtCurrency(ceo.value)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Parceiros</h2>
              <table className="min-w-full text-sm">
                <thead className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Nome</th>
                    <th className="px-3 py-2 text-right">Valor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.partners.length === 0 ? (
                    <tr>
                      <td colSpan={2} className="px-3 py-4 text-center text-sm text-slate-400">
                        Nenhum parceiro recebeu dividendos no período.
                      </td>
                    </tr>
                  ) : (
                    data.partners.map((partner) => (
                      <tr key={partner.name}>
                        <td className="px-3 py-2 text-slate-700">{partner.name}</td>
                        <td className="px-3 py-2 text-right font-semibold text-slate-800">
                          {fmtCurrency(partner.value)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Detalhes por empréstimo</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Cliente</th>
                    <th className="px-3 py-2">Pagamento</th>
                    <th className="px-3 py-2 text-right">Juros</th>
                    <th className="px-3 py-2 text-right">CEOs</th>
                    <th className="px-3 py-2 text-right">Parceiros</th>
                    <th className="px-3 py-2">Responsável</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.loans.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-4 text-center text-sm text-slate-400">
                        Nenhum empréstimo encontrado.
                      </td>
                    </tr>
                  ) : (
                    data.loans.map((loan) => (
                      <tr key={loan.id}>
                        <td className="px-3 py-2 text-slate-700">{loan.client.name}</td>
                        <td className="px-3 py-2 text-slate-500">{fmtDate(loan.paymentDate)}</td>
                        <td className="px-3 py-2 text-right font-semibold text-slate-800">
                          {fmtCurrency(loan.interestAmount)}
                        </td>
                        <td className="px-3 py-2 text-right text-slate-700">
                          {fmtCurrency(loan.ceoShare.amount)}
                        </td>
                        <td className="px-3 py-2 text-right text-slate-700">
                          {fmtCurrency(loan.partnerShare.total)}
                        </td>
                        <td className="px-3 py-2 text-slate-500">{loan.responsible?.name ?? '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
