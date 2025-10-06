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
import Swal from 'sweetalert2';
import withReactContent from 'sweetalert2-react-content';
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

const ReactSwal = withReactContent(Swal);

const openReactModal = (render, options = {}) => {
  let root;
  ReactSwal.fire({
    ...options,
    html: '<div class="swal-react-root"></div>',
    didOpen: () => {
      const container = ReactSwal.getHtmlContainer()?.querySelector('.swal-react-root');
      if (container) {
        root = createRoot(container);
        root.render(render(() => ReactSwal.close()));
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

const loanFormSchema = z
  .object({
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
    principal: z.preprocess((v) => parseBRNumber(v), z.number().positive('Valor deve ser maior que zero')),
    interestPercent: z.preprocess(
      (v) => parseBRNumber(v),
      z.number().min(0, 'Mínimo 0').max(100, 'Máximo 100')
    ),
    ceoShareType: z.enum(['PERCENT', 'AMOUNT']),
    ceoShareValue: z.preprocess(
      (v) => parseBRNumber(v),
      z.number().min(0, 'Valor deve ser maior ou igual a zero')
    ),
    partnerIds: z.array(z.string()).optional(),
    observations: z.string().max(2000, 'Máximo de 2000 caracteres').optional(),
    responsibleReceiverId: z.string().min(1, 'Responsável obrigatório')
  })
  .superRefine((data, ctx) => {
    if (data.ceoShareType === 'PERCENT' && data.ceoShareValue > 100) {
      ctx.addIssue({
        path: ['ceoShareValue'],
        code: z.ZodIssueCode.custom,
        message: 'Percentual deve ser no máximo 100%'
      });
    }
  });

const phoneMask = (value) => {
  if (!value) return '';
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 10) return digits.replace(/(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3');
  return digits.replace(/(\d{2})(\d{5})(\d{0,4})/, '($1) $2-$3');
};

const LoanForm = ({ partners, ceos, onSubmit, initialData, onClose, addToast }) => {
  const labelClass = 'text-xs font-semibold text-slate-600';
  const inputClass =
    'w-full rounded-xl ring-1 ring-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:ring-2 focus:ring-primary focus:outline-none';
  const textareaClass =
    'w-full rounded-xl ring-1 ring-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:ring-2 focus:ring-primary focus:outline-none';
  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    watch,
    setValue,
    setError,
    clearErrors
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
      ceoShareType: initialData?.ceoShare?.type ?? 'PERCENT',
      ceoShareValue:
        initialData?.ceoShare?.type === 'AMOUNT'
          ? initialData?.ceoShare?.amount ?? 0
          : initialData?.ceoShare?.percent ?? 0,
      partnerIds: initialData?.partners?.map((partner) => partner.id) ?? [],
      observations: initialData?.observations ?? '',
      responsibleReceiverId: initialData?.responsible?.id ?? ''
    }
  });

  const client = watch('client');
  const partnerIds = watch('partnerIds') ?? [];
  const principal = parseBRNumber(watch('principal'));
  const interestPercent = parseBRNumber(watch('interestPercent'));
  const ceoShareType = watch('ceoShareType');
  const ceoShareValueRaw = parseBRNumber(watch('ceoShareValue'));
  const responsibleReceiverId = watch('responsibleReceiverId');

  const ceoCount = ceos?.length || 0;
  const calculatedInterest =
    Number.isFinite(principal) && Number.isFinite(interestPercent)
      ? principal * (interestPercent / 100)
      : 0;
  const ceoValue = Number.isFinite(ceoShareValueRaw) ? ceoShareValueRaw : 0;
  const normalizedPercent = ceoShareType === 'PERCENT' ? Math.min(Math.max(ceoValue, 0), 100) : 0;
  const ceoShareAmount =
    ceoShareType === 'AMOUNT'
      ? Math.min(Math.max(ceoValue, 0), calculatedInterest)
      : (calculatedInterest * normalizedPercent) / 100;
  const ceoShareEach = ceoCount > 0 ? ceoShareAmount / ceoCount : 0;
  const partnerShareTotal = Math.max(calculatedInterest - ceoShareAmount, 0);
  const partnerShareEach = partnerIds.length > 0 ? partnerShareTotal / partnerIds.length : partnerShareTotal;

  useEffect(() => {
    if (!responsibleReceiverId && ceos?.length) {
      setValue('responsibleReceiverId', ceos[0].id);
    }
  }, [ceos, responsibleReceiverId, setValue]);

  useEffect(() => {
    if (isSubmitting) {
      Swal.showLoading();
    } else {
      Swal.hideLoading();
    }
  }, [isSubmitting]);

  const submit = async (values) => {
    const payload = {
      ...values,
      partnerIds: values.partnerIds || [],
      principal: parseBRNumber(values.principal),
      interestPercent: parseBRNumber(values.interestPercent),
      ceoShareValue: parseBRNumber(values.ceoShareValue)
    };

    const interestEstimate = payload.principal * (payload.interestPercent / 100);
    if (values.ceoShareType === 'AMOUNT' && payload.ceoShareValue > interestEstimate) {
      setError('ceoShareValue', {
        type: 'manual',
        message: 'Valor dos CEOs não pode exceder o lucro em juros.'
      });
      addToast({ type: 'error', message: 'Valor para CEOs não pode ser maior que os juros calculados.' });
      return;
    }

    clearErrors('ceoShareValue');

    try {
      await onSubmit(payload);
      onClose();
    } catch (error) {
      addToast({ type: 'error', message: error.message || 'Erro ao processar o empréstimo.' });
    } 
  };

  return (
    <form className="max-h-[80vh] overflow-y-auto rounded-2xl bg-white p-6" onSubmit={handleSubmit(submit)}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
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
          className="rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100"
          onClick={onClose}
        >
          Fechar
        </button>
      </div>

      <section className="mt-6 space-y-4">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Dados do cliente</h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          <div className="space-y-1.5">
            <label className={labelClass}>Nome completo</label>
            <input className={inputClass} {...register('client.fullName')} aria-label="Nome completo do cliente" />
            {errors.client?.fullName && <p className="text-xs text-rose-500">{errors.client.fullName.message}</p>}
          </div>
          <div className="space-y-1.5">
            <label className={labelClass}>CPF</label>
            <input
              className={inputClass}
              value={client.cpf}
              onChange={(event) => setValue('client.cpf', event.target.value.replace(/\D/g, ''))}
              aria-label="CPF do cliente"
            />
            {errors.client?.cpf && <p className="text-xs text-rose-500">{errors.client.cpf.message}</p>}
          </div>
          <div className="space-y-1.5">
            <label className={labelClass}>RG</label>
            <input className={inputClass} {...register('client.rg')} aria-label="RG do cliente" />
            {errors.client?.rg && <p className="text-xs text-rose-500">{errors.client.rg.message}</p>}
          </div>
          <div className="space-y-1.5">
            <label className={labelClass}>Telefone principal</label>
            <input
              className={inputClass}
              value={phoneMask(client.primaryPhone)}
              onChange={(event) => setValue('client.primaryPhone', event.target.value.replace(/\D/g, ''))}
              aria-label="Telefone principal"
            />
            {errors.client?.primaryPhone && <p className="text-xs text-rose-500">{errors.client.primaryPhone.message}</p>}
          </div>
          <div className="space-y-1.5">
            <label className={labelClass}>Telefone secundário</label>
            <input
              className={inputClass}
              value={phoneMask(client.secondaryPhone || '')}
              onChange={(event) => setValue('client.secondaryPhone', event.target.value.replace(/\D/g, ''))}
              aria-label="Telefone secundário"
            />
          </div>
          <div className="space-y-1.5 md:col-span-2 xl:col-span-3">
            <label className={labelClass}>Endereço residencial</label>
            <input className={inputClass} {...register('client.residentialAddress')} aria-label="Endereço residencial" />
            {errors.client?.residentialAddress && (
              <p className="text-xs text-rose-500">{errors.client.residentialAddress.message}</p>
            )}
          </div>
          <div className="space-y-1.5 md:col-span-2 xl:col-span-3">
            <label className={labelClass}>Endereço profissional</label>
            <input className={inputClass} {...register('client.workAddress')} aria-label="Endereço profissional" />
            {errors.client?.workAddress && <p className="text-xs text-rose-500">{errors.client.workAddress.message}</p>}
          </div>
          <div className="space-y-1.5">
            <label className={labelClass}>Contato familiar</label>
            <input className={inputClass} {...register('client.familyContactName')} aria-label="Contato familiar" />
          </div>
          <div className="space-y-1.5">
            <label className={labelClass}>Telefone familiar</label>
            <input
              className={inputClass}
              value={phoneMask(client.familyContactPhone || '')}
              onChange={(event) => setValue('client.familyContactPhone', event.target.value.replace(/\D/g, ''))}
              aria-label="Telefone do contato familiar"
            />
          </div>
          <div className="space-y-1.5">
            <label className={labelClass}>Origem do cliente</label>
            <Controller
              name="client.origin"
              control={control}
              render={({ field }) => (
                <Select
                  options={originOptions}
                  value={originOptions.find((o) => o.value === field.value) ?? null}
                  onChange={(selected) => field.onChange(selected?.value ?? '')}
                  placeholder="Selecione..."
                  aria-label="Origem do cliente"
                />
              )}
            />
          </div>
        </div>
      </section>

      <section className="mt-6 space-y-4">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Dados do empréstimo</h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          <div className="space-y-1.5">
            <label className={labelClass}>Órgão vinculado</label>
            <Controller
              name="orgao"
              control={control}
              render={({ field }) => (
                <Select
                  options={orgaoOptions}
                  value={orgaoOptions.find((opt) => opt.value === field.value) ?? null}
                  onChange={(opt) => field.onChange(opt?.value ?? '')}
                  placeholder="Selecione..."
                  aria-label="Órgão vinculado"
                />
              )}
            />
            {errors.orgao && <p className="text-xs text-rose-500">{errors.orgao.message}</p>}
          </div>
          <div className="space-y-1.5">
            <label className={labelClass}>Data de pagamento</label>
            <Controller
              name="paymentDate"
              control={control}
              render={({ field }) => (
                <DatePicker
                  selected={field.value}
                  onChange={(date) => field.onChange(date)}
                  locale="ptBR"
                  dateFormat="dd/MM/yyyy"
                  className={inputClass}
                  placeholderText="Selecione a data"
                />
              )}
            />
          </div>
          <div className="space-y-1.5">
            <label className={labelClass}>Valor principal</label>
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
                  className={inputClass}
                />
              )}
            />
            {errors.principal && <p className="text-xs text-rose-500">{errors.principal.message}</p>}
          </div>
          <div className="space-y-1.5">
            <label className={labelClass}>Taxa de juros (%)</label>
            <Controller
              name="interestPercent"
              control={control}
              render={({ field }) => (
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="0,00"
                  className={inputClass}
                  value={field.value ?? ''}
                  onChange={(event) => field.onChange(event.target.value)}
                  aria-label="Percentual de juros"
                />
              )}
            />
            {errors.interestPercent && <p className="text-xs text-rose-500">{errors.interestPercent.message}</p>}
          </div>
          <div className="space-y-1.5">
            <label className={labelClass}>Responsável pelo recebimento</label>
            <Controller
              name="responsibleReceiverId"
              control={control}
              render={({ field }) => (
                <select
                  className={`${inputClass} pr-8`}
                  value={field.value}
                  onChange={(event) => field.onChange(event.target.value)}
                  aria-label="Responsável pelo recebimento"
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
            {errors.responsibleReceiverId && (
              <p className="text-xs text-rose-500">{errors.responsibleReceiverId.message}</p>
            )}
          </div>
          <div className="space-y-1.5 md:col-span-2 xl:col-span-3">
            <label className={labelClass}>Parceiros envolvidos</label>
            <Controller
              name="partnerIds"
              control={control}
              render={({ field }) => (
                <Select
                  isMulti
                  options={partners.map((partner) => ({ value: partner.id, label: partner.name }))}
                  value={partners
                    .filter((partner) => field.value?.includes(partner.id))
                    .map((partner) => ({ value: partner.id, label: partner.name }))}
                  onChange={(selected) =>
                    field.onChange((selected || []).map((option) => option.value))
                  }
                  placeholder="Selecione os parceiros"
                  aria-label="Parceiros envolvidos"
                />
              )}
            />
          </div>
          <div className="space-y-1.5 md:col-span-2 xl:col-span-3">
            <label className={labelClass}>Observações</label>
            <textarea rows={3} className={textareaClass} {...register('observations')} aria-label="Observações" />
            {errors.observations && <p className="text-xs text-rose-500">{errors.observations.message}</p>}
          </div>
        </div>
      </section>

      <section className="mt-6 space-y-4">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Divisão de lucro</h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <span className={labelClass}>Tipo de cálculo</span>
            <div className="flex flex-wrap gap-3">
              <label
                className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition ${
                  ceoShareType === 'PERCENT'
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                <input
                  type="radio"
                  className="sr-only"
                  value="PERCENT"
                  checked={ceoShareType === 'PERCENT'}
                  onChange={() => {
                    setValue('ceoShareType', 'PERCENT');
                    clearErrors('ceoShareValue');
                  }}
                />
                <span>% dos juros</span>
              </label>
              <label
                className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition ${
                  ceoShareType === 'AMOUNT'
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                <input
                  type="radio"
                  className="sr-only"
                  value="AMOUNT"
                  checked={ceoShareType === 'AMOUNT'}
                  onChange={() => {
                    setValue('ceoShareType', 'AMOUNT');
                    clearErrors('ceoShareValue');
                  }}
                />
                <span>Valor fixo (R$)</span>
              </label>
            </div>
          </div>
          <div className="space-y-2">
            <label className={labelClass}>
              {ceoShareType === 'PERCENT' ? 'Percentual aplicado' : 'Valor destinado aos CEOs'}
            </label>
            {ceoShareType === 'PERCENT' ? (
              <Controller
                name="ceoShareValue"
                control={control}
                render={({ field }) => (
                  <input
                    {...field}
                    type="text"
                    inputMode="decimal"
                    placeholder="0,00"
                    className={inputClass}
                    aria-label="Percentual de divisão dos CEOs"
                  />
                )}
              />
            ) : (
              <Controller
                name="ceoShareValue"
                control={control}
                render={({ field }) => (
                  <CurrencyInput
                    value={field.value ?? ''}
                    onValueChange={(value) => field.onChange(value ?? '')}
                    prefix="R$ "
                    groupSeparator="."
                    decimalSeparator=","
                    allowDecimals
                    decimalsLimit={2}
                    allowNegative={false}
                    className={inputClass}
                    placeholder="R$ 0,00"
                    aria-label="Valor destinado aos CEOs"
                  />
                )}
              />
            )}
            {errors.ceoShareValue && <p className="text-xs text-rose-500">{errors.ceoShareValue.message}</p>}
          </div>
        </div>
        <div className="rounded-xl bg-slate-50/80 p-4 text-sm text-slate-600">
          <p className="font-medium text-slate-700">
            Juros: {fmtCurrency(calculatedInterest || 0)} | CEOs: {fmtCurrency(ceoShareAmount || 0)} (
            {ceoCount > 0 ? fmtCurrency(ceoShareEach || 0) : '—'}/ceo) | Parceiros: {fmtCurrency(partnerShareTotal || 0)}
            {partnerIds.length > 0 ? ` (${fmtCurrency(partnerShareEach || 0)}/parceiro)` : ''}
          </p>
        </div>
      </section>

      <div className="mt-6 flex justify-end gap-3">
        <button
          type="button"
          className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100"
          onClick={onClose}
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-dark disabled:cursor-not-allowed disabled:bg-slate-300"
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
      setPagination((prev) => ({ page, pageSize: prev.pageSize, total: response.total }));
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
    const result = await ReactSwal.fire({
      title: 'Deseja cancelar este empréstimo?',
      text: 'Esta ação é permanente e não contabiliza em relatórios ou no dashboard.',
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
          addToast={addToast}
        />
      ),
      {
        showConfirmButton: false,
        showCloseButton: false,
        width: '90vw',
        customClass: {
          popup: '!p-0 !bg-transparent max-w-4xl'
        }
      }
    );
  };

  const pageCount = useMemo(() => Math.ceil(pagination.total / pagination.pageSize), [pagination]);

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

      <div className="space-y-4">
        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-400 shadow-sm">
            Carregando empréstimos...
          </div>
        ) : loans.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-400 shadow-sm">
            Nenhum empréstimo encontrado.
          </div>
        ) : (
          loans.map((loan) => {
            const status = statusBadge[loan.status] || {
              label: loan.status,
              color: 'bg-slate-200 text-slate-700'
            };
            const overdue = overdueBadge(loan.overdue);
            const isCancelled = loan.status === 'CANCELADO';
            return (
              <div
                key={loan.id}
                className={`rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition ${
                  isCancelled ? 'bg-slate-50 opacity-75' : ''
                }`}
              >
                {/* Header do Card - Cliente e Status */}
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex-1">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
                      <div>
                        <h3 className="text-lg font-semibold text-slate-800">{loan.client.name}</h3>
                        <p className="text-sm text-slate-500">CPF: {loan.client.cpf}</p>
                        <div className="mt-1 flex items-center gap-2">
                          <span className="text-xs text-slate-400">#{loan.shortId}</span>
                          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${overdue.color}`}>
                            {overdue.label}
                          </span>
                          {isCancelled && (
                            <span className="rounded-full bg-slate-300 px-2 py-0.5 text-xs font-semibold text-slate-700">
                              CANCELADO
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 sm:items-end">
                    <span className={`w-fit rounded-full px-3 py-1 text-xs font-semibold ${status.color}`}>
                      {status.label}
                    </span>
                    <select
                      className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-600 disabled:bg-slate-100"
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
                </div>

                {/* Informações Principais */}
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Órgão/Data</p>
                    <p className="text-sm font-medium text-slate-700">{orgaoLabel[loan.orgao] || loan.orgao}</p>
                    <p className="text-xs text-slate-500">{fmtDate(loan.paymentDate)}</p>
                  </div>

                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Valor Principal</p>
                    <p className="text-lg font-bold text-slate-800">{fmtCurrency(loan.principal)}</p>
                  </div>

                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Juros</p>
                    <p className="text-lg font-bold text-emerald-600">{fmtCurrency(loan.interestAmount)}</p>
                    <p className="text-xs text-slate-500">
                      Taxa: {Number(loan.interestPercent || 0).toLocaleString('pt-BR', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2
                      })}%
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Distribuição</p>
                    <div className="space-y-1 text-xs text-slate-600">
                      <div className="flex justify-between">
                        <span>Igor:</span>
                        <span className="font-medium">{fmtCurrency(loan.igorShare)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Rick:</span>
                        <span className="font-medium">{fmtCurrency(loan.rickShare)}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Informações Adicionais */}
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Parceiros</p>
                    <p className="text-sm text-slate-700">{loan.partnerNames.join(', ') || 'Somente CEO'}</p>
                  </div>

                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Responsável</p>
                    <p className="text-sm text-slate-700">{loan.responsible?.name ?? '—'}</p>
                  </div>
                </div>

                {loan.observations && (
                  <div className="mt-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Observações</p>
                    <p className="text-sm text-slate-700">{loan.observations}</p>
                  </div>
                )}

                {/* Botões de Ação */}
                <div className="mt-6 border-t border-slate-100 pt-4">
                  <div className="flex flex-wrap gap-2">
                    <button
                      className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
                      onClick={() => handleDownload(loan, 'contract')}
                    >
                      <Download className="h-4 w-4" />
                      Contrato
                    </button>

                    <button
                      className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
                      onClick={() => handleDownload(loan, 'debt')}
                    >
                      <Download className="h-4 w-4" />
                      Dívida
                    </button>

                    <button
                      className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
                      onClick={() => handleDownload(loan, 'confissao-divida')}
                    >
                      <Download className="h-4 w-4" />
                      Confissão
                    </button>

                    <button
                      className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
                      onClick={() => handleDownload(loan, 'nota-promissoria')}
                    >
                      <Download className="h-4 w-4" />
                      Promissória
                    </button>

                    <button
                      className="flex items-center gap-2 rounded-lg border border-emerald-200 px-3 py-2 text-xs font-medium text-emerald-600 transition hover:bg-emerald-50"
                      onClick={() => handleWhatsapp(loan)}
                      disabled={isCancelled}
                    >
                      <MessageCircle className="h-4 w-4" />
                      WhatsApp
                    </button>

                    <button
                      className="flex items-center gap-2 rounded-lg border border-primary px-3 py-2 text-xs font-medium text-primary transition hover:bg-primary/10"
                      onClick={() => handleOpenOccurrences(loan)}
                    >
                      <StickyNote className="h-4 w-4" />
                      Ocorrências
                    </button>

                    <button
                      className="flex items-center gap-2 rounded-lg border border-sky-200 px-3 py-2 text-xs font-medium text-sky-600 transition hover:bg-sky-50"
                      onClick={() => openLoanModal(loan)}
                      disabled={isCancelled}
                    >
                      <Pencil className="h-4 w-4" />
                      Editar
                    </button>

                    <button
                      className="flex items-center gap-2 rounded-lg border border-rose-200 px-3 py-2 text-xs font-medium text-rose-600 transition hover:bg-rose-50"
                      onClick={() => handleCancelLoan(loan)}
                      disabled={isCancelled}
                    >
                      <Ban className="h-4 w-4" />
                      Cancelar
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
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
