import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../stores/auth.jsx';
import { useToast } from '../components/ToastProvider.jsx';

const loginSchema = z.object({
  email: z.string().email('Informe um email válido'),
  password: z.string().min(1, 'Informe sua senha')
});

export default function LoginPage() {
  const { isAuthenticated, login, loading } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || '/dashboard';

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });

  if (isAuthenticated) {
    return <Navigate to={from} replace />;
  }

  const onSubmit = async (values) => {
    try {
      await login(values);
      addToast({ type: 'success', message: 'Login realizado com sucesso!' });
      navigate(from, { replace: true });
    } catch (error) {
      const message = error.response?.data?.error || 'Não foi possível autenticar';
      addToast({ type: 'error', message });
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-primary/10 via-muted to-white px-6">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-xl">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-bold text-primary">Banco Amigão</h1>
          <p className="mt-2 text-sm text-slate-500">Acesso temporariamente restrito ao CEO</p>
        </div>
        <form className="space-y-5" onSubmit={handleSubmit(onSubmit)}>
          <div className="space-y-2">
            <label className="text-sm font-semibold text-slate-600">Email</label>
            <input
              type="email"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
              placeholder="rick.brandao@icloud.com"
              {...register('email')}
            />
            {errors.email && <p className="text-xs text-rose-500">{errors.email.message}</p>}
          </div>
          <div className="space-y-2">
            <label className="text-sm font-semibold text-slate-600">Senha</label>
            <input
              type="password"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
              placeholder="Senha"
              {...register('password')}
            />
            {errors.password && <p className="text-xs text-rose-500">{errors.password.message}</p>}
          </div>
          <button
            type="submit"
            disabled={isSubmitting || loading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-dark disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            {isSubmitting ? 'Entrando...' : 'Entrar'}
          </button>
        </form>
        <div className="mt-6 rounded-lg bg-muted p-4 text-xs text-slate-500">
          <p>
            <strong>Email:</strong> rick.brandao@icloud.com
          </p>
          <p>
            <strong>Senha:</strong> Senha2020@@
          </p>
        </div>
      </div>
    </div>
  );
}
