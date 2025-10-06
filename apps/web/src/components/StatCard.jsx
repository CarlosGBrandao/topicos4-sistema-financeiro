import clsx from 'clsx';

export default function StatCard({
  icon: Icon,
  label,
  value,
  helper,
  tone = 'primary',
  autoSpan = true,
  spanAt = 14
}) {
  const valueStr = value?.toString() ?? '';
  const shouldSpan = autoSpan && valueStr.length >= spanAt;

  return (
    <div
      className={clsx(
        'w-full rounded-2xl border bg-white p-5 shadow-sm transition hover:shadow-md',
        tone === 'primary' && 'border-primary/20',
        tone === 'danger' && 'border-rose-200',
        shouldSpan && 'sm:col-span-2'
      )}
    >
      {/* flex-wrap permite que o ícone quebre para a próxima linha se faltar espaço */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>

          <p className="mt-3 text-2xl font-semibold text-slate-800 whitespace-nowrap">
            {value}
          </p>

          {helper && <p className="mt-2 text-xs text-slate-400">{helper}</p>}
        </div>

        {Icon && (
          <span className="shrink-0 rounded-full bg-primary/10 p-3 text-primary">
            <Icon className="h-6 w-6" />
          </span>
        )}
      </div>
    </div>
  );
}
