import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import Select from 'react-select';
import DatePicker, { registerLocale } from 'react-datepicker';
import { ptBR } from 'date-fns/locale';
import CurrencyInput from 'react-currency-input-field';
import { createRoot } from 'react-dom/client';
import { Ban, Download, MessageCircle, Pencil, Plus, RefreshCcw, StickyNote } from 'lucide-react';
import {
  fetchLoans,
  createLoan as createLoanRequest,
  updateLoan as updateLoanRequest,
  updateLoanStatus,
  getLoanDetails,
  createOccurrence,
  downloadDocument,
  cancelLoan
} from '../services/loans.js';
import { fetchPartners } from '../services/partners.js';
import { fetchCeos } from '../services/users.js';
import { useToast } from '../components/ToastProvider.jsx';
import { fmtCurrency, fmtDate, orgaoLabel, overdueBadge, statusBadge } from '../utils/formatters.js';
import { useDebounce } from '../hooks/useDebounce.js';
import 'react-datepicker/dist/react-datepicker.css';

registerLocale('ptBR', ptBR);

const ensureSwal = () => {
  const { Swal } = window;
  if (!Swal) {
    throw new Error('SweetAlert2 não está disponível. Verifique se o script foi carregado.');
  }
  return Swal;
};

const openReactModal = (render, options = {}) => {
  const SwalInstance = ensureSwal();
  let root;
  SwalInstance.fire({
    ...options,
    html: '<div class="swal-react-root"></div>',
    didOpen: () => {
      const container = SwalInstance.getHtmlContainer()?.querySelector('.swal-react-root');
      if (container) {
        root = createRoot(container);
        root.render(render(() => SwalInstance.close()));
      }
      options.didOpen?.();
    },
    willClose: () => {
      if (root) root.unmount();
      options.willClose?.();
    }
  });
};

const statusOptions = [
  { value: 'PENDENTE', label: 'Pendente' },
  { value: 'EM_ANDAMENTO', label: 'Em andamento' },
  { value: 'CONCLUIDO', label: 'Concluído' },
  { value: 'CANCELADO', label: 'Cancelado' }
];

const statusUpdateOptions = statusOptions.filter((option) => option.value !== 'CANCELADO');

const orgaoOptions = [
  { value: 'ORGAO_1', label: 'Órgão 1' },
  { value: 'ORGAO_2', label: 'Órgão 2' },
  { value: 'ORGAO_3', label: 'Órgão 3' },
  { value: 'ORGAO_4', label: 'Órgão 4' }
];

const originOptions = [
  { value: 'INDICACAO', label: 'Indicação' },
  { value: 'FACEBOOK', label: 'Facebook' },
  { value: 'INSTAGRAM', label: 'Instagram' },
  { value: 'OUTROS', label: 'Outros' }
];

const parseBRNumber = (v) => {
  if (v === '' || v === null || v === undefined) return NaN;
  if (typeof v === 'number') return v;
  const s = String(v).replace(/\./g, '').replace(',', '.');
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : NaN;
};

const loanFormSchema = z.object({
  client: z.object({
    fullName: z.string().min(3, 'Nome obrigatório'),
    cpf: z.string().min(11, 'CPF obrigatório'),
    rg: z.string().min(3, 'RG obrigatório'),
    primaryPhone: z.string().min(10, 'Telefone obrigatório'),
    secondaryPhone: z.string().optional(),
    residentialAddress: z.string().min(3, 'Endereço residencial obrigatório'),
    workAddress: z.string().min(3, 'Endereço profissional obrigatório'),
    familyContactName: z.string().optional(),
    familyContactPhone: z.string().optional(),
    origin: z.string()
  }),
  orgao: z.string().min(1, 'Órgão obrigatório'),
  paymentDate: z.date({ required_error: 'Data de pagamento obrigatória' }),
  principal: z
    .preprocess((v) => parseBRNumber(v), z.number().positive('Valor deve ser maior que zero')),
  interestPercent: z
    .preprocess((v) => parseBRNumber(v), z.number().min(0, 'Mínimo 0').max(100, 'Máximo 100')),
  ceoPercentage: z
    .preprocess((v) => parseBRNumber(v), z.number().min(0, 'Mínimo 0').max(100, 'Máximo 100')),
  partnerIds: z.array(z.string()).optional(),
  observations: z.string().max(2000, 'Máximo de 2000 caracteres').optional(),
  responsibleId: z.string().min(1, 'Responsável obrigatório')
});

const phoneMask = (value) => {
  if (!value) return '';
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 10) return digits.replace(/(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3');
  return digits.replace(/(\d{2})(\d{5})(\d{0,4})/, '($1) $2-$3');
};

const LoanForm = ({ partners, ceos, onSubmit, initialData, onClose }) => {
  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    watch,
    setValue
  } = useForm({
    resolver: zodResolver(loanFormSchema),
    defaultValues: {
      client: {
        fullName: initialData?.client?.name ?? '',
        cpf: initialData?.client?.cpf ?? '',
        rg: initialData?.client?.rg ?? '',
        primaryPhone: initialData?.client?.primaryPhone ?? '',
        secondaryPhone: initialData?.client?.secondaryPhone ?? '',
        residentialAddress: initialData?.client?.residentialAddress ?? '',
        workAddress: initialData?.client?.workAddress ?? '',
        familyContactName: initialData?.client?.familyContactName ?? '',
        familyContactPhone: initialData?.client?.familyContactPhone ?? '',
        origin: initialData?.client?.origin ?? 'INDICACAO'
      },
      orgao: initialData?.orgao ?? 'ORGAO_1',
      paymentDate: initialData?.paymentDate ? new Date(initialData.paymentDate) : new Date(),
      principal: initialData?.principal ?? '',
      interestPercent: initialData?.interestPercent ?? '',
      ceoPercentage: initialData?.ceoPercentage ?? 0,
      partnerIds: initialData?.partners?.map((partner) => partner.id) ?? [],
      observations: initialData?.observations ?? '',
      responsibleId: initialData?.responsible?.id ?? ''
    }
  });

  const client = watch('client');
  const partnerIds = watch('partnerIds') ?? [];
  const principal = parseBRNumber(watch('principal'));
  const interestPercent = parseBRNumber(watch('interestPercent'));
  const ceoPercentage = parseBRNumber(watch('ceoPercentage'));
  const calculatedInterest = Number.isFinite(principal) && Number.isFinite(interestPercent)
    ? principal * (interestPercent / 100)
    : null;
  const ceoShare =
    calculatedInterest !== null && Number.isFinite(ceoPercentage)
      ? (calculatedInterest * (ceoPercentage / 100)) / 2
      : null;
  const responsibleId = watch('responsibleId');

  useEffect(() => {
    if (!responsibleId && ceos?.length) {
      setValue('responsibleId', ceos[0].id);
    }
  }, [ceos, responsibleId, setValue]);

  const submit = async (values) => {
    const payload = {
      ...values,
      partnerIds: values.partnerIds || [],
      principal: parseBRNumber(values.principal),
      interestPercent: parseBRNumber(values.interestPercent),
      ceoPercentage: parseBRNumber(values.ceoPercentage)
    };
    try {
      await onSubmit(payload);
      onClose();
    } catch (error) {
      // erro tratado fora
    }
  };

  return (
    <form className="max-h-[80vh] overflow-y-auto rounded-2xl bg-white p-6" onSubmit={handleSubmit(submit)}>
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-800">
            {initialData ? 'Editar empréstimo' : 'Novo empréstimo'}
          </h2>
          <p className="text-sm text-slate-500">
            Preencha os dados abaixo para calcular automaticamente a distribuição dos juros.
          </p>
        </div>
        <button
          type="button"
          className="rounded-lg border border-slate-200 px-3 py-1 text-sm font-medium text-slate-500 hover:bg-slate-100"
          onClick={onClose}
        >
          Fechar
        </button>
      </div>

      <section className="mt-6 grid gap-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-4 lg:grid-cols-2">
        <h3 className="lg:col-span-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Dados do cliente</h3>
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-500">Nome completo</label>
          <input className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30" {...register('client.fullName')} />
          {errors.client?.fullName && <p className="text-xs text-rose-500">{errors.client.fullName.message}</p>}
        </div>
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-500">CPF</label>
          <input
            className="w-full rounded-lg border border-slate-200 px-3 py-2"
            value={client.cpf}
            onChange={(event) => setValue('client.cpf', event.target.value.replace(/\D/g, ''))}
          />
          {errors.client?.cpf && <p className="text-xs text-rose-500">{errors.client.cpf.message}</p>}
        </div>
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-500">RG</label>
          <input className="w-full rounded-lg border border-slate-200 px-3 py-2" {...register('client.rg')} />
          {errors.client?.rg && <p className="text-xs text-rose-500">{errors.client.rg.message}</p>}
        </div>
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-500">Telefone principal</label>
          <input
            className="w-full rounded-lg border border-slate-200 px-3 py-2"
            value={phoneMask(client.primaryPhone)}
            onChange={(event) => setValue('client.primaryPhone', event.target.value.replace(/\D/g, ''))}
          />
          {errors.client?.primaryPhone && <p className="text-xs text-rose-500">{errors.client.primaryPhone.message}</p>}
        </div>
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-500">Telefone secundário</label>
          <input
            className="w-full rounded-lg border border-slate-200 px-3 py-2"
            value={phoneMask(client.secondaryPhone || '')}
            onChange={(event) => setValue('client.secondaryPhone', event.target.value.replace(/\D/g, ''))}
          />
        </div>
        <div className="space-y-2 lg:col-span-2">
          <label className="text-xs font-semibold text-slate-500">Endereço residencial</label>
          <input className="w-full rounded-lg border border-slate-200 px-3 py-2" {...register('client.residentialAddress')} />
          {errors.client?.residentialAddress && (
            <p className="text-xs text-rose-500">{errors.client.residentialAddress.message}</p>
          )}
        </div>
        <div className="space-y-2 lg:col-span-2">
          <label className="text-xs font-semibold text-slate-500">Endereço profissional</label>
          <input className="w-full rounded-lg border border-slate-200 px-3 py-2" {...register('client.workAddress')} />
          {errors.client?.workAddress && <p className="text-xs text-rose-500">{errors.client.workAddress.message}</p>}
        </div>
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-500">Contato familiar</label>
          <input className="w-full rounded-lg border border-slate-200 px-3 py-2" {...register('client.familyContactName')} />
        </div>
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-500">Telefone familiar</label>
          <input
            className="w-full rounded-lg border border-slate-200 px-3 py-2"
            value={phoneMask(client.familyContactPhone || '')}
            onChange={(event) => setValue('client.familyContactPhone', event.target.value.replace(/\D/g, ''))}
          />
        </div>
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-500">Origem do cliente</label>
          <Controller
            name="client.origin"
            control={control}
            render={({ field }) => (
              <Select
                options={originOptions}
                value={originOptions.find((o) => o.value === field.value) ?? null}
                onChange={(selected) => field.onChange(selected?.value ?? '')}
                placeholder="Selecione..."
              />
            )}
          />
        </div>
      </section>

      <section className="mt-6 grid gap-4 rounded-2xl border border-slate-200 bg-white p-4 lg:grid-cols-2">
        <h3 className="lg:col-span-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Informações do empréstimo</h3>
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-500">Órgão vinculado</label>
          <Controller
            name="orgao"
            control={control}
            render={({ field }) => (
              <Select
                options={orgaoOptions}
                value={orgaoOptions.find((opt) => opt.value === field.value) ?? null}
                onChange={(opt) => field.onChange(opt?.value ?? '')}
                placeholder="Selecione..."
              />
            )}
          />
          {errors.orgao && <p className="text-xs text-rose-500">{errors.orgao.message}</p>}
        </div>
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-500">Data de pagamento</label>
          <Controller
            name="paymentDate"
            control={control}
            render={({ field }) => (
              <DatePicker
                selected={field.value}
                onChange={(date) => field.onChange(date)}
                locale="ptBR"
                dateFormat="dd/MM/yyyy"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            )}
          />
        </div>
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-500">Valor principal</label>
          <Controller
            name="principal"
            control={control}
            render={({ field }) => (
              <CurrencyInput
                value={field.value ?? ''}
                onValueChange={(val) => field.onChange(val ?? '')}
                prefix="R$ "
                groupSeparator="."
                decimalSeparator="," 
                allowDecimals
                decimalsLimit={2}
                allowNegative={false}
                allowEmpty
                placeholder="R$ 0,00"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            )}
          />
          {errors.principal && <p className="text-xs text-rose-500">{errors.principal.message}</p>}
        </div>
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-500">% de juros</label>
          <Controller
            name="interestPercent"
            control={control}
            render={({ field }) => (
              <input
                type="text"
                inputMode="decimal"
                placeholder="0,00"
                value={field.value ?? ''}
                onChange={(e) => field.onChange(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            )}
          />
          {errors.interestPercent && <p className="text-xs text-rose-500">{errors.interestPercent.message}</p>}
        </div>
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-500">% dos CEOs</label>
          <Controller
            name="ceoPercentage"
            control={control}
            render={({ field }) => (
              <input
                type="text"
                inputMode="decimal"
                placeholder="0,00"
                value={field.value ?? ''}
                onChange={(e) => field.onChange(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            )}
          />
          {errors.ceoPercentage && <p className="text-xs text-rose-500">{errors.ceoPercentage.message}</p>}
        </div>
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-500">Responsável pelo recebimento</label>
          <Controller
            name="responsibleId"
            control={control}
            render={({ field }) => (
              <select
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
                value={field.value}
                onChange={(event) => field.onChange(event.target.value)}
              >
                <option value="" disabled>
                  Selecione o responsável
                </option>
                {ceos.map((ceo) => (
                  <option key={ceo.id} value={ceo.id}>
                    {ceo.name}
                  </option>
                ))}
              </select>
            )}
          />
          {errors.responsibleId && <p className="text-xs text-rose-500">{errors.responsibleId.message}</p>}
        </div>
        <div className="space-y-2 lg:col-span-2">
          <label className="text-xs font-semibold text-slate-500">Parceiros envolvidos</label>
          <Controller
            name="partnerIds"
            control={control}
            render={({ field }) => (
              <Select
                isMulti
                options={partners.map((partner) => ({ value: partner.id, label: partner.name }))}
                value={partners
                  .filter((p) => field.value?.includes(p.id))
                  .map((p) => ({ value: p.id, label: p.name }))}
                onChange={(selected) => field.onChange(selected.map((o) => o.value))}
                placeholder="Selecione os parceiros"
              />
            )}
          />
        </div>
        <div className="lg:col-span-2 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-500">
            <p className="font-semibold text-slate-600">Lucro estimado (juros)</p>
            <p className="text-base font-bold text-slate-800">
              {calculatedInterest !== null ? fmtCurrency(calculatedInterest) : '—'}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-500">
            <p className="font-semibold text-slate-600">Cada CEO</p>
            <p className="text-base font-bold text-slate-800">
              {ceoShare !== null ? fmtCurrency(ceoShare) : '—'}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-500">
            <p className="font-semibold text-slate-600">Parceiros ({partnerIds.length || 0})</p>
            <p className="text-base font-bold text-slate-800">
              {calculatedInterest !== null && ceoShare !== null
                ? fmtCurrency(calculatedInterest - ceoShare * 2)
                : '—'}
            </p>
          </div>
        </div>
        <div className="space-y-2 lg:col-span-2">
          <label className="text-xs font-semibold text-slate-500">Observações</label>
          <textarea
            rows={3}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
            {...register('observations')}
          />
          {errors.observations && <p className="text-xs text-rose-500">{errors.observations.message}</p>}
        </div>
      </section>

      <div className="mt-6 flex justify-end gap-3">
        <button
          type="button"
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
          onClick={onClose}
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-dark disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {isSubmitting ? 'Salvando...' : initialData ? 'Atualizar empréstimo' : 'Cadastrar empréstimo'}
        </button>
      </div>
    </form>
  );
};

const OccurrenceContent = ({ initialLoan, onClose, onCreated }) => {
  const [currentLoan, setCurrentLoan] = useState(initialLoan);
  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting }
  } = useForm({ defaultValues: { note: '' } });

  const onSubmit = async (values) => {
    const updated = await onCreated(values);
    setCurrentLoan(updated);
    reset({ note: '' });
  };

  return (
    <div className="max-h-[70vh] overflow-y-auto rounded-2xl bg-white p-6">
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-800">Ocorrências</h2>
          <p className="text-sm text-slate-500">Acompanhe o histórico deste empréstimo.</p>
        </div>
        <button
          type="button"
          className="rounded-lg border border-slate-200 px-3 py-1 text-sm font-medium text-slate-500 hover:bg-slate-100"
          onClick={onClose}
        >
          Fechar
        </button>
      </div>
      <div className="mt-4 space-y-4">
        {currentLoan?.occurrences?.length ? (
          currentLoan.occurrences.map((occurrence) => (
            <div key={occurrence.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-sm text-slate-700">{occurrence.note}</p>
              <span className="mt-2 block text-xs text-slate-400">
                {fmtDate(occurrence.createdAt)} · {occurrence.user?.name}
              </span>
            </div>
          ))
        ) : (
          <p className="text-sm text-slate-400">Nenhuma ocorrência registrada.</p>
        )}
      </div>
      <form className="mt-6 space-y-3" onSubmit={handleSubmit(onSubmit)}>
        <textarea
          className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
          rows={4}
          placeholder="Escreva uma nova ocorrência"
          {...register('note', { required: true })}
        />
        <button
          className="w-full rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark disabled:opacity-60"
          disabled={isSubmitting}
        >
          {isSubmitting ? 'Registrando...' : 'Registrar ocorrência'}
        </button>
      </form>
    </div>
  );
};

const openOccurrenceModal = ({ loan, onCreated }) => {
  openReactModal(
    (close) => <OccurrenceContent initialLoan={loan} onCreated={onCreated} onClose={close} />,
    {
      showConfirmButton: false,
      showCloseButton: false,
      width: '600px',
      customClass: {
        popup: '!p-0 !bg-transparent max-w-2xl'
      }
    }
  );
};

export default function LoansPage() {
  const [loans, setLoans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    query: '',
    orgao: null,
    partnerId: null,
    status: null,
    startDate: null,
    endDate: null
  });
  const [pagination, setPagination] = useState({ page: 1, pageSize: 10, total: 0 });
  const [partners, setPartners] = useState([]);
  const [ceos, setCeos] = useState([]);
  const debouncedQuery = useDebounce(filters.query, 500);
  const { addToast } = useToast();

  const loadPartners = async () => {
    const data = await fetchPartners();
    setPartners(data);
  };

  const loadCeos = async () => {
    const data = await fetchCeos();
    setCeos(data);
  };

  const buildParams = (overrides = {}) => ({
    query: overrides.query ?? (filters.query ? filters.query : undefined),
    orgao: overrides.orgao ?? filters.orgao?.value,
    partnerId: overrides.partnerId ?? filters.partnerId?.value,
    status: overrides.status ?? filters.status?.value,
    startDate: overrides.startDate ?? (filters.startDate ? filters.startDate.toISOString() : undefined),
    endDate: overrides.endDate ?? (filters.endDate ? filters.endDate.toISOString() : undefined)
  });

  const loadLoans = async (page = 1, extra = {}) => {
    setLoading(true);
    try {
      const params = { page, pageSize: pagination.pageSize, ...buildParams(extra) };
      const response = await fetchLoans(params);
      setLoans(response.items);
      setPagination({ page, pageSize: pagination.pageSize, total: response.total });
    } catch {
      addToast({ type: 'error', message: 'Erro ao carregar empréstimos' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPartners();
    loadCeos();
  }, []);

  useEffect(() => {
    loadLoans(1, { query: debouncedQuery || undefined });
  }, [debouncedQuery, filters.orgao, filters.partnerId, filters.status, filters.startDate, filters.endDate]);

  const handleCreateLoan = async (values) => {
    try {
      await createLoanRequest({
        ...values,
        partnerIds: values.partnerIds || []
      });
      addToast({ type: 'success', message: 'Empréstimo criado com sucesso' });
      await loadLoans(1);
    } catch (error) {
      const message = error.response?.data?.error || 'Erro ao criar empréstimo';
      addToast({ type: 'error', message });
      throw error;
    }
  };

  const handleUpdateLoan = async (loan, values) => {
    try {
      const updated = await updateLoanRequest(loan.id, {
        ...values,
        partnerIds: values.partnerIds || []
      });
      setLoans((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      addToast({ type: 'success', message: 'Empréstimo atualizado com sucesso' });
    } catch (error) {
      const message = error.response?.data?.error || 'Erro ao atualizar empréstimo';
      addToast({ type: 'error', message });
      throw error;
    }
  };

  const handleStatusChange = async (loan, status) => {
    try {
      const updated = await updateLoanStatus(loan.id, status);
      setLoans((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      addToast({ type: 'success', message: 'Status atualizado' });
    } catch (error) {
      const message = error.response?.data?.error || 'Erro ao atualizar status';
      addToast({ type: 'error', message });
    }
  };

  const handleOpenOccurrences = async (loan) => {
    const detail = await getLoanDetails(loan.id);
    openOccurrenceModal({
      loan: detail,
      onCreated: async (values) => {
        await createOccurrence(loan.id, values);
        const refreshed = await getLoanDetails(loan.id);
        addToast({ type: 'success', message: 'Ocorrência registrada' });
        return refreshed;
      }
    });
  };

  const handleDownload = async (loan, type) => {
    await downloadDocument(loan.id, type);
  };

  const handleWhatsapp = (loan) => {
    const phone = loan.client.primaryPhone;
    const overdue = loan.overdue;
    const message = `Olá ${loan.client.name}, aqui é o Banco Amigão. O empréstimo nº ${loan.shortId} no valor de ${fmtCurrency(
      loan.totalWithInterest
    )} vence em ${fmtDate(loan.paymentDate)}.${overdue ? ' Estamos aguardando a regularização.' : ''}`;
    const url = `https://wa.me/55${phone}?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank');
  };

  const handleCancelLoan = async (loan) => {
    const swal = ensureSwal();
    const result = await swal.fire({
      title: 'Deseja cancelar este empréstimo?',
      text: 'Esta ação é permanente e não pode ser desfeita.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sim, cancelar',
      cancelButtonText: 'Manter ativo',
      confirmButtonColor: '#ef4444'
    });

    if (!result.isConfirmed) return;

    try {
      const updated = await cancelLoan(loan.id);
      setLoans((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      addToast({ type: 'success', message: 'Empréstimo cancelado' });
    } catch (error) {
      const message = error.response?.data?.error || 'Erro ao cancelar empréstimo';
      addToast({ type: 'error', message });
    }
  };

  const openLoanModal = (loan = null) => {
    openReactModal(
      (close) => (
        <LoanForm
          partners={partners}
          ceos={ceos}
          initialData={loan}
          onSubmit={(values) => (loan ? handleUpdateLoan(loan, values) : handleCreateLoan(values))}
          onClose={close}
        />
      ),
      {
        showConfirmButton: false,
        showCloseButton: false,
        width: '90vw',
        customClass: {
          popup: '!p-0 !bg-transparent max-w-5xl'
        }
      }
    );
  };

  const pageCount = useMemo(() => Math.ceil(pagination.total / pagination.pageSize), [pagination]);

  const actionBtn =
    'flex h-10 w-full items-center gap-2 rounded-lg border px-3 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-60';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-800">Empréstimos</h1>
          <p className="text-sm text-slate-500">Acompanhe toda a carteira do Banco Amigão.</p>
        </div>
        <button
          onClick={() => openLoanModal()}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-dark"
        >
          <Plus className="h-4 w-4" /> Novo empréstimo
        </button>
      </div>

      <div className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:grid-cols-6">
        <input
          value={filters.query}
          onChange={(event) => setFilters((prev) => ({ ...prev, query: event.target.value }))}
          className="lg:col-span-2 rounded-lg border border-slate-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
          placeholder="Buscar por nome, CPF ou RG"
        />
        <Select
          className="lg:col-span-1"
          placeholder="Órgão"
          value={filters.orgao}
          onChange={(selected) => setFilters((prev) => ({ ...prev, orgao: selected }))}
          isClearable
          options={orgaoOptions}
        />
        <Select
          className="lg:col-span-1"
          placeholder="Parceiro"
          value={filters.partnerId}
          onChange={(selected) => setFilters((prev) => ({ ...prev, partnerId: selected }))}
          isClearable
          options={partners.map((partner) => ({ value: partner.id, label: partner.name }))}
        />
        <Select
          className="lg:col-span-1"
          placeholder="Status"
          value={filters.status}
          onChange={(selected) => setFilters((prev) => ({ ...prev, status: selected }))}
          isClearable
          options={statusOptions}
        />
        <div className="flex items-center gap-2">
          <DatePicker
            selected={filters.startDate}
            onChange={(date) => setFilters((prev) => ({ ...prev, startDate: date }))}
            placeholderText="Data início"
            locale="ptBR"
            dateFormat="dd/MM/yyyy"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
          <DatePicker
            selected={filters.endDate}
            onChange={(date) => setFilters((prev) => ({ ...prev, endDate: date }))}
            placeholderText="Data fim"
            locale="ptBR"
            dateFormat="dd/MM/yyyy"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
          <button
            className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-100"
            onClick={() => {
              setFilters({ query: '', orgao: null, partnerId: null, status: null, startDate: null, endDate: null });
            }}
          >
            <RefreshCcw className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-100 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Cliente</th>
              <th className="px-4 py-3">Observações</th>
              <th className="px-4 py-3">Data (órgão)</th>
              <th className="px-4 py-3 text-right">Juros</th>
              <th className="px-4 py-3 text-right">Igor</th>
              <th className="px-4 py-3 text-right">Rick</th>
              <th className="px-4 py-3 text-right">Taxa</th>
              <th className="px-4 py-3 text-right">Valor emprestado atual</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Parceiros</th>
              <th className="px-4 py-3">Responsável</th>
              <th className="px-4 py-3 w-[240px]">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={12} className="px-4 py-6 text-center text-sm text-slate-400">
                  Carregando empréstimos...
                </td>
              </tr>
            ) : loans.length === 0 ? (
              <tr>
                <td colSpan={12} className="px-4 py-6 text-center text-sm text-slate-400">
                  Nenhum empréstimo encontrado.
                </td>
              </tr>
            ) : (
              loans.map((loan) => {
                const status = statusBadge[loan.status] || {
                  label: loan.status,
                  color: 'bg-slate-200 text-slate-700'
                };
                const overdue = overdueBadge(loan.overdue);
                const isCancelled = loan.status === 'CANCELADO';
                return (
                  <tr
                    key={loan.id}
                    className={`${isCancelled ? 'bg-slate-100 text-slate-500' : 'bg-white'} transition`}
                  >
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1">
                        <span className="font-semibold text-slate-700">{loan.client.name}</span>
                        <span className="text-xs text-slate-400">CPF {loan.client.cpf}</span>
                        <div className="flex items-center gap-2 text-xs text-slate-400">
                          <span>#{loan.shortId}</span>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${overdue.color}`}>
                            {overdue.label}
                          </span>
                          {isCancelled && (
                            <span className="rounded-full bg-slate-300 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                              CANCELADO
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {loan.observations ? loan.observations : '—'}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600">{orgaoLabel[loan.orgao] || loan.orgao}</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-700">
                      {fmtCurrency(loan.interestAmount)}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-600">{fmtCurrency(loan.igorShare)}</td>
                    <td className="px-4 py-3 text-right text-slate-600">{fmtCurrency(loan.rickShare)}</td>
                    <td className="px-4 py-3 text-right text-slate-600">{loan.interestPercent}%</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-700">{fmtCurrency(loan.principal)}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-2">
                        <span className={`w-fit rounded-full px-3 py-1 text-xs font-semibold ${status.color}`}>
                          {status.label}
                        </span>
                        <select
                          className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-600 disabled:bg-slate-100"
                          value={loan.status}
                          onChange={(event) => handleStatusChange(loan, event.target.value)}
                          disabled={isCancelled}
                        >
                          {statusUpdateOptions.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">{loan.partnerNames.join(', ') || 'Somente CEO'}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{loan.responsible?.name ?? '—'}</td>
                    <td className="px-4 py-3 w-[240px]">
                      <div className="grid grid-cols-1 gap-2">
                        <button
                          className={`${actionBtn} border-slate-200 text-slate-600 hover:bg-slate-100`}
                          onClick={() => handleDownload(loan, 'contract')}
                        >
                          <Download className="h-4 w-4 shrink-0" />
                          <span className="truncate">Contrato</span>
                        </button>
                        <button
                          className={`${actionBtn} border-slate-200 text-slate-600 hover:bg-slate-100`}
                          onClick={() => handleDownload(loan, 'debt')}
                        >
                          <Download className="h-4 w-4 shrink-0" />
                          <span className="truncate">Dívida</span>
                        </button>
                        <button
                          className={`${actionBtn} border-slate-200 text-slate-600 hover:bg-slate-100`}
                          onClick={() => handleDownload(loan, 'confissao-divida')}
                        >
                          <Download className="h-4 w-4 shrink-0" />
                          <span className="truncate">Confissão</span>
                        </button>
                        <button
                          className={`${actionBtn} border-slate-200 text-slate-600 hover:bg-slate-100`}
                          onClick={() => handleDownload(loan, 'nota-promissoria')}
                        >
                          <Download className="h-4 w-4 shrink-0" />
                          <span className="truncate">Promissória</span>
                        </button>
                        <button
                          className={`${actionBtn} border-emerald-200 text-emerald-600 hover:bg-emerald-50`}
                          onClick={() => handleWhatsapp(loan)}
                          disabled={isCancelled}
                        >
                          <MessageCircle className="h-4 w-4 shrink-0" />
                          <span className="truncate">WhatsApp</span>
                        </button>
                        <button
                          className={`${actionBtn} border-primary text-primary hover:bg-primary/10`}
                          onClick={() => handleOpenOccurrences(loan)}
                        >
                          <StickyNote className="h-4 w-4 shrink-0" />
                          <span className="truncate">Ocorrências</span>
                        </button>
                        <button
                          className={`${actionBtn} border-sky-200 text-sky-600 hover:bg-sky-50`}
                          onClick={() => openLoanModal(loan)}
                          disabled={isCancelled}
                        >
                          <Pencil className="h-4 w-4 shrink-0" />
                          <span className="truncate">Editar</span>
                        </button>
                        <button
                          className={`${actionBtn} border-rose-200 text-rose-600 hover:bg-rose-50`}
                          onClick={() => handleCancelLoan(loan)}
                          disabled={isCancelled}
                        >
                          <Ban className="h-4 w-4 shrink-0" />
                          <span className="truncate">Cancelar</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {pageCount > 1 && (
        <div className="flex items-center justify-end gap-3 text-sm text-slate-600">
          <span>
            Página {pagination.page} de {pageCount}
          </span>
          <div className="flex items-center gap-2">
            <button
              className="rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-50"
              disabled={pagination.page === 1}
              onClick={() => loadLoans(pagination.page - 1)}
            >
              Anterior
            </button>
            <button
              className="rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-50"
              disabled={pagination.page === pageCount}
              onClick={() => loadLoans(pagination.page + 1)}
            >
              Próxima
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
