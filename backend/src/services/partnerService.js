const { randomUUID } = require('crypto');
const { withData, readOnly } = require('../db/storage');

const normalizeName = (name) => String(name || '').trim();

const listPartners = async () =>
  readOnly((data) =>
    (data.partners || [])
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' })),
  );

const createPartner = async ({ name }) => {
  const trimmed = normalizeName(name);
  if (!trimmed) {
    const error = new Error('Nome do parceiro é obrigatório.');
    error.status = 400;
    throw error;
  }

  return withData((data) => {
    const exists = (data.partners || []).some(
      (partner) => partner.name.toLowerCase() === trimmed.toLowerCase(),
    );
    if (exists) {
      const duplicateError = new Error('Parceiro já cadastrado.');
      duplicateError.status = 409;
      throw duplicateError;
    }

    const partner = {
      id: randomUUID(),
      name: trimmed,
      createdAt: new Date().toISOString(),
    };

    if (!Array.isArray(data.partners)) {
      data.partners = [];
    }

    data.partners.push(partner);
    return partner;
  });
};

module.exports = {
  listPartners,
  createPartner,
};
