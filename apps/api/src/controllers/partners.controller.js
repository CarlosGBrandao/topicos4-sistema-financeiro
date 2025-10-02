import prisma from '../lib/prisma.js';
import { partnerCreateSchema, partnerUpdateSchema } from '../schemas/partner.schema.js';

export const listPartners = async (req, res) => {
  try {
    const { name } = req.query;
    const partners = await prisma.partner.findMany({
      where: name
        ? {
            name: {
              contains: name,
              mode: 'insensitive'
            }
          }
        : undefined,
      orderBy: { createdAt: 'desc' }
    });

    res.json({ data: partners, error: null });
  } catch (error) {
    console.error(error);
    res.status(500).json({ data: null, error: 'Erro ao listar parceiros' });
  }
};

export const createPartner = async (req, res) => {
  try {
    const payload = partnerCreateSchema.parse(req.body);
    const partner = await prisma.partner.create({ data: payload });

    const duplicates = await prisma.partner.findMany({
      where: {
        name: {
          equals: payload.name,
          mode: 'insensitive'
        }
      }
    });

    const warningDuplicates = duplicates.length > 1;

    res.status(201).json({
      data: { partner, warningDuplicates, duplicates },
      error: null
    });
  } catch (error) {
    console.error(error);
    if (error?.issues) {
      return res.status(400).json({ data: null, error: error.issues.map((i) => i.message).join(', ') });
    }
    res.status(500).json({ data: null, error: 'Erro ao criar parceiro' });
  }
};

export const updatePartner = async (req, res) => {
  try {
    const payload = partnerUpdateSchema.parse(req.body);
    const { id } = req.params;
    const partner = await prisma.partner.update({ where: { id }, data: payload });
    res.json({ data: partner, error: null });
  } catch (error) {
    console.error(error);
    if (error?.code === 'P2025') {
      return res.status(404).json({ data: null, error: 'Parceiro não encontrado' });
    }
    if (error?.issues) {
      return res.status(400).json({ data: null, error: error.issues.map((i) => i.message).join(', ') });
    }
    res.status(500).json({ data: null, error: 'Erro ao atualizar parceiro' });
  }
};

export const togglePartnerActive = async (req, res) => {
  try {
    const { id } = req.params;
    const partner = await prisma.partner.findUnique({ where: { id } });
    if (!partner) {
      return res.status(404).json({ data: null, error: 'Parceiro não encontrado' });
    }
    const updated = await prisma.partner.update({ where: { id }, data: { active: !partner.active } });
    res.json({ data: updated, error: null });
  } catch (error) {
    console.error(error);
    res.status(500).json({ data: null, error: 'Erro ao atualizar parceiro' });
  }
};

export const deletePartner = async (req, res) => {
  try {
    const { id } = req.params;
    await prisma.partner.delete({ where: { id } });
    res.status(204).json({ data: null, error: null });
  } catch (error) {
    console.error(error);
    if (error?.code === 'P2025') {
      return res.status(404).json({ data: null, error: 'Parceiro não encontrado' });
    }
    res.status(500).json({ data: null, error: 'Erro ao remover parceiro' });
  }
};
