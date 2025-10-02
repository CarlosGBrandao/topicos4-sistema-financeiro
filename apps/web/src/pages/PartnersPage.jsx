import { useEffect, useMemo, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import * as Switch from '@radix-ui/react-switch';
import { Plus, Pencil, Trash2, AlertTriangle } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  fetchPartners,
  createPartner as createPartnerRequest,
  updatePartner as updatePartnerRequest,
  togglePartnerActive,
  deletePartner as deletePartnerRequest
} from '../services/partners.js';
import { useToast } from '../components/ToastProvider.jsx';
import { useDebounce } from '../hooks/useDebounce.js';

const partnerSchema = z.object({
  name: z.string().min(2, 'Nome obrigatório')
});

const PartnerFormContent = ({ onOpenChange, onSubmit, defaultValues, title }) => {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    reset
  } = useForm({ resolver: zodResolver(partnerSchema), defaultValues });

  useEffect(() => {
    reset(defaultValues);
  }, [defaultValues, reset]);

  const submit = async (values) => {
    await onSubmit(values);
    onOpenChange(false);
  };

  return (
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 bg-slate-900/60" />
      <Dialog.Content className="fixed left-1/2 top-1/2 w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white p-6 shadow-xl">
        <Dialog.Title className="text-lg font-semibold text-slate-800">{title}</Dialog.Title>
        <form className="mt-6 space-y-5" onSubmit={handleSubmit(submit)}>
          <div className="space-y-2">
            <label className="text-sm font-semibold text-slate-600">Nome do parceiro</label>
            <input
              className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
              placeholder="Nome"
              {...register('name')}
            />
            {errors.name && <p className="text-xs text-rose-500">{errors.name.message}</p>}
          </div>
          <div className="flex justify-end gap-3">
            <Dialog.Close className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">
              Cancelar
            </Dialog.Close>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-dark disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {isSubmitting ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </form>
      </Dialog.Content>
    </Dialog.Portal>
  );
};

export default function PartnersPage() {
  const [partners, setPartners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [editingPartner, setEditingPartner] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [warning, setWarning] = useState(null);
  const { addToast } = useToast();
  const debouncedSearch = useDebounce(search, 500);

  const loadPartners = async (params = {}) => {
    setLoading(true);
    try {
      const data = await fetchPartners(params);
      setPartners(data);
    } catch (error) {
      console.error(error);
      addToast({ type: 'error', message: 'Erro ao carregar parceiros' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPartners(debouncedSearch ? { name: debouncedSearch } : {});
  }, [debouncedSearch]);

  const handleCreate = async (values) => {
    try {
      const { partner, warningDuplicates, duplicates } = await createPartnerRequest(values);
      setPartners((prev) => [partner, ...prev]);
      if (warningDuplicates) {
        setWarning(duplicates);
        addToast({ type: 'info', message: 'Já existe parceiro com esse nome' });
      } else {
        setWarning(null);
        addToast({ type: 'success', message: 'Parceiro criado' });
      }
    } catch (error) {
      const message = error.response?.data?.error || 'Erro ao criar parceiro';
      addToast({ type: 'error', message });
    }
  };

  const handleUpdate = async (values) => {
    try {
      const updated = await updatePartnerRequest(editingPartner.id, values);
      setPartners((prev) => prev.map((partner) => (partner.id === updated.id ? updated : partner)));
      addToast({ type: 'success', message: 'Parceiro atualizado' });
      setEditingPartner(null);
    } catch (error) {
      const message = error.response?.data?.error || 'Erro ao atualizar parceiro';
      addToast({ type: 'error', message });
    }
  };

  const handleToggleActive = async (partner) => {
    try {
      const updated = await togglePartnerActive(partner.id);
      setPartners((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    } catch (error) {
      const message = error.response?.data?.error || 'Erro ao atualizar status';
      addToast({ type: 'error', message });
    }
  };

  const handleDelete = async (partner) => {
    if (!confirm(`Deseja remover ${partner.name}?`)) return;
    try {
      await deletePartnerRequest(partner.id);
      setPartners((prev) => prev.filter((item) => item.id !== partner.id));
      addToast({ type: 'success', message: 'Parceiro removido' });
    } catch (error) {
      const message = error.response?.data?.error || 'Erro ao remover parceiro';
      addToast({ type: 'error', message });
    }
  };

  const activeWarningNames = useMemo(() => warning?.map((item) => item.name).join(', '), [warning]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-800">Parceiros</h1>
          <p className="text-sm text-slate-500">Gerencie a base de parceiros do Banco Amigão.</p>
        </div>
        <Dialog.Root open={modalOpen} onOpenChange={setModalOpen}>
          <Dialog.Trigger className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-dark">
            <Plus className="h-4 w-4" /> Novo parceiro
          </Dialog.Trigger>
          {modalOpen && (
            <PartnerFormContent
              onOpenChange={setModalOpen}
              onSubmit={handleCreate}
              defaultValues={{ name: '' }}
              title="Cadastrar parceiro"
            />
          )}
        </Dialog.Root>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="w-full max-w-sm rounded-lg border border-slate-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
          placeholder="Buscar por nome"
        />
        {activeWarningNames && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
            <AlertTriangle className="h-4 w-4" /> Já existe(m) parceiro(s) com esse nome: {activeWarningNames}
          </div>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-100 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">ID</th>
              <th className="px-4 py-3">Nome</th>
              <th className="px-4 py-3">Ativo</th>
              <th className="px-4 py-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-sm text-slate-400">
                  Carregando parceiros...
                </td>
              </tr>
            ) : partners.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-sm text-slate-400">
                  Nenhum parceiro encontrado.
                </td>
              </tr>
            ) : (
              partners.map((partner, index) => (
                <tr key={partner.id} className={index % 2 === 0 ? 'bg-white' : 'bg-slate-50/60'}>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">{partner.id.slice(0, 8)}</td>
                  <td className="px-4 py-3 font-medium text-slate-700">{partner.name}</td>
                  <td className="px-4 py-3">
                    <Switch.Root
                      className="relative h-5 w-10 rounded-full bg-slate-200 outline-none data-[state=checked]:bg-primary"
                      checked={partner.active}
                      onCheckedChange={() => handleToggleActive(partner)}
                    >
                      <Switch.Thumb className="block h-4 w-4 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[22px]" />
                    </Switch.Root>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <Dialog.Root
                        open={editingPartner?.id === partner.id}
                        onOpenChange={(open) => {
                          if (!open) setEditingPartner(null);
                          else setEditingPartner(partner);
                        }}
                      >
                        <Dialog.Trigger className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-100">
                          <Pencil className="mr-1 inline h-4 w-4" /> Editar
                        </Dialog.Trigger>
                        {editingPartner?.id === partner.id && (
                          <PartnerFormContent
                            onOpenChange={(open) => {
                              if (!open) setEditingPartner(null);
                            }}
                            onSubmit={handleUpdate}
                            defaultValues={{ name: partner.name }}
                            title="Editar parceiro"
                          />
                        )}
                      </Dialog.Root>
                      <button
                        className="rounded-lg border border-rose-200 px-3 py-1 text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
                        onClick={() => handleDelete(partner)}
                      >
                        <Trash2 className="mr-1 inline h-4 w-4" /> Excluir
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
