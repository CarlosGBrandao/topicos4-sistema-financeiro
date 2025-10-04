import { z } from 'zod';

const cpfRegex = /^\d{11}$/;
const rgRegex = /^[0-9A-Za-z.-]{5,}$/;
const phoneRegex = /^\d{10,11}$/;

const clientSchema = z.object({
  fullName: z.string().min(3, 'Nome obrigatório'),
  cpf: z
    .string()
    .transform((value) => value.replace(/\D/g, ''))
    .refine((value) => cpfRegex.test(value), 'CPF inválido'),
  rg: z.string().min(3, 'RG obrigatório').refine((value) => rgRegex.test(value), 'RG inválido'),
  primaryPhone: z
    .string()
    .transform((value) => value.replace(/\D/g, ''))
    .refine((value) => phoneRegex.test(value), 'Telefone inválido'),
  secondaryPhone: z
    .string()
    .optional()
    .transform((value) => (value ? value.replace(/\D/g, '') : undefined)),
  residentialAddress: z.string().min(3, 'Endereço residencial obrigatório'),
  workAddress: z.string().min(3, 'Endereço de trabalho obrigatório'),
  familyContactName: z.string().optional(),
  familyContactPhone: z
    .string()
    .optional()
    .transform((value) => (value ? value.replace(/\D/g, '') : undefined)),
  origin: z.enum(['INDICACAO', 'FACEBOOK', 'INSTAGRAM', 'OUTROS'])
});

const paymentDateSchema = z
  .string()
  .or(z.date())
  .transform((value) => new Date(value))
  .refine((date) => !Number.isNaN(date.getTime()), 'Data de pagamento inválida');

const numericField = () =>
  z
    .string()
    .or(z.number())
    .transform((value) => Number(value))
    .refine((value) => !Number.isNaN(value), 'Valor inválido');

export const loanCreateSchema = z
  .object({
    client: clientSchema,
    orgao: z.enum(['ORGAO_1', 'ORGAO_2', 'ORGAO_3', 'ORGAO_4']),
    paymentDate: paymentDateSchema,
    principal: numericField().refine((value) => value > 0, 'Valor do empréstimo deve ser positivo'),
    interestPercent: numericField().refine(
      (value) => value >= 0 && value <= 100,
      'Percentual de juros inválido'
    ),
    ceoShareType: z.enum(['PERCENT', 'AMOUNT']),
    ceoShareValue: numericField().refine((value) => value >= 0, 'Valor inválido'),
    partnerIds: z.array(z.string()).default([]),
    status: z.enum(['PENDENTE', 'EM_ANDAMENTO', 'CONCLUIDO', 'CANCELADO']).default('PENDENTE'),
    creditorDisplayName: z.string().optional(),
    observations: z.string().max(2000).optional(),
    responsibleReceiverId: z.string().min(1, 'Responsável obrigatório')
  })
  .superRefine((data, ctx) => {
    if (data.ceoShareType === 'PERCENT' && data.ceoShareValue > 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Percentual dos CEOs deve estar entre 0 e 100',
        path: ['ceoShareValue']
      });
    }
  });

export const loanUpdateSchema = z
  .object({
    client: clientSchema.partial().optional(),
    orgao: z.enum(['ORGAO_1', 'ORGAO_2', 'ORGAO_3', 'ORGAO_4']).optional(),
    paymentDate: paymentDateSchema.optional(),
    principal: numericField()
      .refine((value) => value > 0, 'Valor inválido')
      .optional(),
    interestPercent: numericField()
      .refine((value) => value >= 0 && value <= 100, 'Percentual inválido')
      .optional(),
    ceoShareType: z.enum(['PERCENT', 'AMOUNT']).optional(),
    ceoShareValue: numericField()
      .refine((value) => value >= 0, 'Valor inválido')
      .optional(),
    partnerIds: z.array(z.string()).optional(),
    status: z.enum(['PENDENTE', 'EM_ANDAMENTO', 'CONCLUIDO', 'CANCELADO']).optional(),
    creditorDisplayName: z.string().optional(),
    observations: z.string().max(2000).optional(),
    responsibleReceiverId: z.string().min(1, 'Responsável obrigatório').optional()
  })
  .superRefine((data, ctx) => {
    if (data.ceoShareType === 'PERCENT' && data.ceoShareValue !== undefined && data.ceoShareValue > 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Percentual dos CEOs deve estar entre 0 e 100',
        path: ['ceoShareValue']
      });
    }
  });

export const loanStatusSchema = z.object({
  status: z.enum(['PENDENTE', 'EM_ANDAMENTO', 'CONCLUIDO'])
});

export const occurrenceSchema = z.object({
  note: z.string().min(3, 'Observação obrigatória')
});
