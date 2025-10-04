import { Menu, LogOut, LineChart, Users, Landmark, FileBarChart, X, ChevronDown } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { useAuth } from '../stores/auth.jsx';

const navItems = [
  { to: '/dashboard', label: 'Dashboard', icon: LineChart },
  { to: '/partners', label: 'Parceiros', icon: Users },
  { to: '/loans', label: 'Empréstimos', icon: Landmark }
];

export default function AppShell({ children }) {
  const [open, setOpen] = useState(false);
  const [reportsOpen, setReportsOpen] = useState(false);
  const location = useLocation();
  const { user, logout } = useAuth();

  useEffect(() => {
    if (location.pathname.startsWith('/reports')) {
      setReportsOpen(true);
    }
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen bg-muted">
      {open && (
        <button
          aria-label="Fechar menu"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
        />
      )}

      <aside
        className={clsx(
          'z-50 w-64 bg-white shadow-lg overflow-y-auto',
          'fixed inset-y-0 left-0 transform transition-transform duration-200 lg:transform-none',
          open ? 'translate-x-0' : '-translate-x-full',
          'lg:static lg:sticky lg:top-0 lg:h-screen'
        )}
      >
        <div className="flex items-center justify-between border-b px-6 py-4">
          <span className="text-lg font-semibold text-primary">Banco Amigão</span>
          <button
            className="rounded-full p-2 text-slate-600 hover:bg-muted lg:hidden"
            onClick={() => setOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex flex-col gap-1 p-4">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                clsx(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition',
                  isActive ? 'bg-primary text-white shadow' : 'text-slate-600 hover:bg-slate-100'
                )
              }
              onClick={() => setOpen(false)}
            >
              <Icon className="h-5 w-5" />
              {label}
            </NavLink>
          ))}
          <div className="mt-2 space-y-1">
            <button
              type="button"
              onClick={() => setReportsOpen((prev) => !prev)}
              className={clsx(
                'flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition',
                location.pathname.startsWith('/reports')
                  ? 'bg-primary text-white shadow'
                  : 'text-slate-600 hover:bg-slate-100'
              )}
            >
              <span className="flex items-center gap-3">
                <FileBarChart className="h-5 w-5" /> Relatórios
              </span>
              <ChevronDown className={clsx('h-4 w-4 transition', reportsOpen && 'rotate-180')} />
            </button>
            {reportsOpen && (
              <div className="ml-10 flex flex-col gap-1">
                <NavLink
                  to="/reports/dividends"
                  className={({ isActive }) =>
                    clsx(
                      'rounded-lg px-3 py-2 text-sm font-medium transition',
                      isActive ? 'bg-primary/10 text-primary' : 'text-slate-600 hover:bg-slate-100'
                    )
                  }
                  onClick={() => setOpen(false)}
                >
                  Relatório de Dividendos
                </NavLink>
                <NavLink
                  to="/reports/loans"
                  className={({ isActive }) =>
                    clsx(
                      'rounded-lg px-3 py-2 text-sm font-medium transition',
                      isActive ? 'bg-primary/10 text-primary' : 'text-slate-600 hover:bg-slate-100'
                    )
                  }
                  onClick={() => setOpen(false)}
                >
                  Relatório Geral de Empréstimo
                </NavLink>
              </div>
            )}
          </div>
        </nav>
      </aside>

      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b bg-white px-6 py-4 shadow-sm">
          <div className="flex items-center gap-3">
            <button
              className="rounded-full p-2 text-slate-600 hover:bg-muted lg:hidden"
              onClick={() => setOpen((v) => !v)}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-lg font-semibold text-slate-800">Bem-vindo, {user?.name}</h1>
              <p className="text-xs text-slate-500">Controle seus empréstimos com carinho.</p>
            </div>
          </div>
          <button
            className="inline-flex items-center gap-2 rounded-full border border-primary px-3 py-1.5 text-sm font-semibold text-primary transition hover:bg-primary hover:text-white"
            onClick={logout}
          >
            <LogOut className="h-4 w-4" /> Sair
          </button>
        </header>

        <main className="flex-1 overflow-y-auto px-4 py-6 lg:px-8">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
