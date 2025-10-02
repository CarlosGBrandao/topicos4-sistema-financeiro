import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';
import { fmtCurrency } from '../utils/formatters.js';

const tooltipFormatter = (value) => fmtCurrency(value);

export default function DualLineChart({ data }) {
  return (
    <ResponsiveContainer width="100%" height={320}>
      <LineChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
        <XAxis dataKey="label" stroke="#94a3b8" />
        <YAxis stroke="#94a3b8" tickFormatter={(value) => (value ? fmtCurrency(value) : '')} />
        <Tooltip formatter={tooltipFormatter} />
        <Legend />
        <Line type="monotone" dataKey="principal" name="Principal" stroke="#0b7285" strokeWidth={3} />
        <Line type="monotone" dataKey="totalWithInterest" name="Total c/ juros" stroke="#f59f00" strokeWidth={3} />
      </LineChart>
    </ResponsiveContainer>
  );
}
