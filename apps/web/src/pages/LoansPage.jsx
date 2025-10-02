import { useEffect, useMemo, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import Select from 'react-select';
import DatePicker, { registerLocale } from 'react-datepicker';
import { ptBR } from 'date-fns/locale';
import CurrencyInput from 'react-currency-input-field';
import { Download, MessageCircle, Plus, RefreshCcw, StickyNote } from 'lucide-react';
import {
  fetchLoans,
  createLoan as createLoanRequest,
  updateLoanStatus,
  getLoanDetails,
  createOccurrence,
  downloadDocument
} from '../services/loans.js';
import { fetchPartners } from '../services/partners.js';
import { useToast } from '../components/ToastProvider.jsx';
import { fmtCurrency, fmtDate, orgaoLabel, overdueBadge, statusBadge } from '../utils/formatters.js';
import { useDebounce } from '../hooks/useDebounce.js';
import 'react-datepicker/dist/react-datepicker.css';

registerLocale('ptBR', ptBR);

const statusOptions = [
  { value: 'PENDENTE', label: 'Pendente' },
  { value: 'EM_ANDAMENTO', label: 'Em andamento' },
  { value: 'CONCLUIDO', label: 'Concluído' }
];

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

// Converte strings "1.234,56" -> 1234.56 e "10,5" -> 10.5
const parseBRNumber = (v) => {
  if (v === '' || v === null || v === undefined) return NaN;
  if (typeof v === 'number') return v;
  const s = String(v).replace(/\./g, '').replace(',', '.');
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : NaN;
};

const loanSchema = z.object({
  client: z.object({
    fullName: z.string().min(3, 'Nome obrigatório'),
    cpf: z.string().min(11, 'CPF obrigatório'),
    rg: z.string().min(3, 'RG obrigatório'),
    primaryPhone: z.string().min(10, 'Telefone obrigatório'),
    secondaryPhone: z.string().optional(),
    residentialAddress: z.string().min(3, 'Endereço residencial obrigatório'),
    workAddress: z.string().min(3, 'Endereço de trabalho obrigatório'),
    familyContactName: z.string().optional(),
    familyContactPhone: z.string().optional(),
    origin: z.string()
  }),
  orgao: z.string(),
  paymentDate: z.date({ required_error: 'Data de pagamento obrigatória' }),
  principal: z.preprocess(
    (v) => parseBRNumber(v),
    z.number().positive('Valor deve ser maior que zero')
  ),
  interestPercent: z.preprocess(
    (v) => parseBRNumber(v),
    z.number().min(0, 'Mínimo 0').max(100, 'Máximo 100')
  ),
  partnerIds: z.array(z.string()).optional()
});

const phoneMask = (value) => {
  if (!value) return '';
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 10) {
    return digits.replace(/(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3');
  }
  return digits.replace(/(\d{2})(\d{5})(\d{0,4})/, '($1) $2-$3');
};

const LoanFormContent = ({ partners, onSubmit, onOpenChange }) => {
  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    watch,
    setValue
  } = useForm({
    resolver: zodResolver(loanSchema),
    defaultValues: {
      client: {
        fullName: '',
        cpf: '',
        rg: '',
        primaryPhone: '',
        secondaryPhone: '',
        residentialAddress: '',
        workAddress: '',
        familyContactName: '',
        familyContactPhone: '',
        origin: 'INDICACAO'
      },
      orgao: 'ORGAO_1',
      paymentDate: new Date(),
      principal: '',          // string durante edição
      interestPercent: '',    // string durante edição
      partnerIds: []
    }
  });

  const submit = async (values) => {
    await onSubmit(values);
    onOpenChange(false);
  };

  const client = watch('client');

  return (
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 bg-slate-900/60" />
      <Dialog.Content className="fixed left-1/2 top-1/2 h-[90vh] w-full max-w-4xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl bg-white p-8 shadow-xl">
        <Dialog.Title className="text-lg font-semibold text-slate-800">Novo empréstimo</Dialog.Title>
        <form className="mt-6 space-y-6" onSubmit={handleSubmit(submit)}>
          <section className="grid gap-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-4 lg:grid-cols-2">
            <h3 className="lg:col-span-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
              Dados do cliente
            </h3>
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-500">Nome completo</label>
              <input
                className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
                {...register('client.fullName')}
              />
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
              {errors.client?.primaryPhone && (
                <p className="text-xs text-rose-500">{errors.client.primaryPhone.message}</p>
              )}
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
              {errors.client?.workAddress && (
                <p className="text-xs text-rose-500">{errors.client.workAddress.message}</p>
              )}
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
                    {...field}
                    options={originOptions}
                    defaultValue={originOptions[0]}
                    onChange={(selected) => field.onChange(selected.value)}
                  />
                )}
              />
            </div>
          </section>

          <section className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-4 lg:grid-cols-2">
            <h3 className="lg:col-span-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
              Informações do empréstimo
            </h3>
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
      isClearable={false}
      placeholder="Selecione..."
    />
  )}
/>
{errors.orgao && (
  <p className="text-xs text-rose-500">{errors.orgao.message}</p>
)}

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
      value={field.value ?? ''}          // guardamos string
      onValueChange={(val) => field.onChange(val ?? '')}
      // API da v3:
      prefix="R$ "
      groupSeparator="."
      decimalSeparator=","
      allowDecimals
      decimalsLimit={2}
      allowNegative={false}
      allowEmpty                          // deixa vazio ao invés de forçar 0,00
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
              {errors.interestPercent && (
                <p className="text-xs text-rose-500">{errors.interestPercent.message}</p>
              )}
            </div>

            <div className="space-y-2 lg:col-span-2">
              <label className="text-xs font-semibold text-slate-500">Parceiros envolvidos</label>
              <Controller
                name="partnerIds"
                control={control}
                render={({ field }) => (
                  <Select
                    {...field}
                    isMulti
                    options={partners.map((partner) => ({ value: partner.id, label: partner.name }))}
                    value={partners
                      .filter((partner) => field.value?.includes(partner.id))
                      .map((partner) => ({ value: partner.id, label: partner.name }))}
                    onChange={(selected) => field.onChange(selected.map((option) => option.value))}
                  />
                )}
              />
            </div>
          </section>

          <div className="flex justify-end gap-3">
            <Dialog.Close className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">
              Cancelar
            </Dialog.Close>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-dark disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {isSubmitting ? 'Cadastrando...' : 'Cadastrar empréstimo'}
            </button>
          </div>
        </form>
      </Dialog.Content>
    </Dialog.Portal>
  );
};

const OccurrenceDrawer = ({ loan, open, onOpenChange, onCreated }) => {
  const { register, handleSubmit, reset } = useForm({ defaultValues: { note: '' } });

  const onSubmit = async (values) => {
    await onCreated(values);
    reset({ note: '' });
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {open && (
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-slate-900/60" />
          <Dialog.Content className="fixed right-0 top-0 h-full w-full max-w-md overflow-y-auto bg-white p-6 shadow-xl">
            <Dialog.Title className="flex items-center justify-between text-lg font-semibold text-slate-800">
              Ocorrências
              <Dialog.Close className="text-sm font-medium text-primary">Fechar</Dialog.Close>
            </Dialog.Title>
            <div className="mt-4 space-y-4">
              {loan?.occurrences?.length ? (
                loan.occurrences.map((occurrence) => (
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
              <button className="w-full rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark">
                Registrar ocorrência
              </button>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      )}
    </Dialog.Root>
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
  const [modalOpen, setModalOpen] = useState(false);
  const [occurrenceLoan, setOccurrenceLoan] = useState(null);
  const debouncedQuery = useDebounce(filters.query, 500);
  const { addToast } = useToast();

  const loadPartners = async () => {
    const data = await fetchPartners();
    setPartners(data);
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
  }, []);

  useEffect(() => {
    loadLoans(1, { query: debouncedQuery || undefined });
  }, [debouncedQuery, filters.orgao, filters.partnerId, filters.status, filters.startDate, filters.endDate]);

  const handleCreateLoan = async (values) => {
    try {
      await createLoanRequest({
        ...values,
        interestPercent: values.interestPercent,
        principal: values.principal,
        partnerIds: values.partnerIds || []
      });
      addToast({ type: 'success', message: 'Empréstimo criado com sucesso' });
      await loadLoans(1);
    } catch (error) {
      const message = error.response?.data?.error || 'Erro ao criar empréstimo';
      addToast({ type: 'error', message });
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
    setOccurrenceLoan(detail);
  };

  const handleCreateOccurrence = async (values) => {
    await createOccurrence(occurrenceLoan.id, values);
    const detail = await getLoanDetails(occurrenceLoan.id);
    setOccurrenceLoan(detail);
    addToast({ type: 'success', message: 'Ocorrência registrada' });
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

  const pageCount = useMemo(() => Math.ceil(pagination.total / pagination.pageSize), [pagination]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-800">Empréstimos</h1>
          <p className="text-sm text-slate-500">Acompanhe toda a carteira do Banco Amigão.</p>
        </div>
        <Dialog.Root open={modalOpen} onOpenChange={setModalOpen}>
          <Dialog.Trigger className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-dark">
            <Plus className="h-4 w-4" /> Novo empréstimo
          </Dialog.Trigger>
          {modalOpen && (
            <LoanFormContent partners={partners} onSubmit={handleCreateLoan} onOpenChange={setModalOpen} />
          )}
        </Dialog.Root>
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
              <th className="px-4 py-3">Nº</th>
              <th className="px-4 py-3">Cliente</th>
              <th className="px-4 py-3">Órgão</th>
              <th className="px-4 py-3">Data empréstimo</th>
              <th className="px-4 py-3">Pagamento</th>
              <th className="px-4 py-3 text-right">Valor</th>
              <th className="px-4 py-3 text-right">Juros %</th>
              <th className="px-4 py-3 text-right">Total c/ juros</th>
              <th className="px-4 py-3">Atraso</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Parceiros</th>
              <th className="px-4 py-3 text-right">Ações</th>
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
              loans.map((loan, index) => {
                const status = statusBadge[loan.status];
                const overdue = overdueBadge(loan.overdue);
                return (
                  <tr key={loan.id} className={index % 2 === 0 ? 'bg-white' : 'bg-slate-50/60'}>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{loan.shortId}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col">
                        <span className="font-semibold text-slate-700">{loan.client.name}</span>
                        <span className="text-xs text-slate-400">CPF {loan.client.cpf}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600">{orgaoLabel[loan.orgao]}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{fmtDate(loan.createdAt)}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{fmtDate(loan.paymentDate)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-700">{fmtCurrency(loan.principal)}</td>
                    <td className="px-4 py-3 text-right text-slate-600">{loan.interestPercent}%</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-700">
                      {fmtCurrency(loan.totalWithInterest)}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${overdue.color}`}>{overdue.label}</span>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-600"
                        value={loan.status}
                        onChange={(event) => handleStatusChange(loan, event.target.value)}
                      >
                        {statusOptions.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">{loan.partnerNames.join(', ') || 'Somente CEO'}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-2">
                        <button
                          className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-100"
                          onClick={() => handleDownload(loan, 'contract')}
                        >
                          <Download className="mr-1 inline h-4 w-4" /> Contrato
                        </button>
                        <button
                          className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-100"
                          onClick={() => handleDownload(loan, 'debt')}
                        >
                          <Download className="mr-1 inline h-4 w-4" /> Dívida
                        </button>
                        <button
                          className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-100"
                          onClick={() => handleDownload(loan, 'confissao-divida')}
                        >
                          <Download className="mr-1 inline h-4 w-4" /> Confissão
                        </button>
                        <button
                          className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-100"
                          onClick={() => handleDownload(loan, 'nota-promissoria')}
                        >
                          <Download className="mr-1 inline h-4 w-4" /> Promissória
                        </button>
                        <button
                          className="rounded-lg border border-emerald-200 px-2 py-1 text-xs text-emerald-600 hover:bg-emerald-50"
                          onClick={() => handleWhatsapp(loan)}
                        >
                          <MessageCircle className="mr-1 inline h-4 w-4" /> WhatsApp
                        </button>
                        <button
                          className="rounded-lg border border-primary px-2 py-1 text-xs text-primary hover:bg-primary/10"
                          onClick={() => handleOpenOccurrences(loan)}
                        >
                          <StickyNote className="mr-1 inline h-4 w-4" /> Ocorrências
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

      <OccurrenceDrawer
        loan={occurrenceLoan}
        open={Boolean(occurrenceLoan)}
        onOpenChange={(open) => {
          if (!open) setOccurrenceLoan(null);
        }}
        onCreated={handleCreateOccurrence}
      />
    </div>
  );
}
