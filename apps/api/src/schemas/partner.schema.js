import { z } from 'zod';

export const partnerCreateSchema = z.object({
  name: z.string().min(2, 'Nome obrigatório')
});

export const partnerUpdateSchema = z.object({
  name: z.string().min(2, 'Nome obrigatório')
});
