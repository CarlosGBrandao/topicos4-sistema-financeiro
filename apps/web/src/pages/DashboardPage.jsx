import { useEffect, useState } from 'react';
import { Users, PiggyBank, AlarmClock, Coins, TrendingUp } from 'lucide-react';
import StatCard from '../components/StatCard.jsx';
import DualLineChart from '../components/DualLineChart.jsx';
import { fetchDashboardSummary } from '../services/dashboard.js';
import { fmtCurrency } from '../utils/formatters.js';
import { useToast } from '../components/ToastProvider.jsx';

const tabs = [
  { key: 'annual', label: 'Anual (12 meses)' },
  { key: 'monthly', label: 'Mensal (mês atual)' },
];

export default function DashboardPage() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('annual');
  const { addToast } = useToast();

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        const data = await fetchDashboardSummary();
        setSummary(data);
      } catch (error) {
        console.error(error);
        addToast({ type: 'error', message: 'Erro ao carregar dados do dashboard' });
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [addToast]);

  const cards = summary?.cards || {};
  const chartData = summary?.charts?.[activeTab] || [];

  return (
    <div className="space-y-8">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          icon={Users}
          label="Parceiros ativos (TESTE)z"
          value={loading ? '...' : cards.activePartners}
          helper="Rede comprometida com o sucesso"
        />
        <StatCard
          icon={PiggyBank}
          label="Total movimentado no ano"
          value={loading ? '...' : fmtCurrency(cards.totalYear)}
          helper="Soma com juros no ano corrente"
        />
        <StatCard
          icon={TrendingUp}
          label="Lucro (juros)"
          value={loading ? '...' : fmtCurrency(cards.interestYear)}
          helper="Lucro bruto previsto para os CEOs e parceiros"
        />
        <StatCard
          icon={AlarmClock}
          label="Empréstimos em atraso"
          value={loading ? '...' : cards.overdueCount}
          helper="Status diferente de concluído"
          tone="danger"
        />
        <StatCard
          icon={Coins}
          label="Valor total em atraso"
          value={loading ? '...' : fmtCurrency(cards.overdueTotal)}
          helper="Considera total com juros"
          tone="danger"
        />
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-800">Movimentação financeira</h2>
            <p className="text-sm text-slate-500">
              Acompanhe os principais indicadores de principal e total com juros.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-full bg-slate-100 p-1 text-sm">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`rounded-full px-4 py-1.5 font-semibold transition ${
                  activeTab === tab.key ? 'bg-white text-primary shadow' : 'text-slate-500'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-6 h-80">
          {loading ? (
            <div className="flex h-full items-center justify-center text-sm text-slate-400">
              Carregando gráfico...
            </div>
          ) : (
            <DualLineChart data={chartData} />
          )}
        </div>
      </div>
    </div>
  );
}
