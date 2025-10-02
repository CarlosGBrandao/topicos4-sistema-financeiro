import clsx from 'clsx';

export default function StatCard({ icon: Icon, label, value, helper, tone = 'primary' }) {
  return (
    <div
      className={clsx(
        'rounded-2xl border bg-white p-5 shadow-sm transition hover:shadow-md',
        tone === 'primary' && 'border-primary/20',
        tone === 'danger' && 'border-rose-200'
      )}
    >
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
          <p className="mt-3 text-2xl font-semibold text-slate-800">{value}</p>
          {helper && <p className="mt-2 text-xs text-slate-400">{helper}</p>}
        </div>
        {Icon && (
          <span className="rounded-full bg-primary/10 p-3 text-primary">
            <Icon className="h-6 w-6" />
          </span>
        )}
      </div>
    </div>
  );
}
