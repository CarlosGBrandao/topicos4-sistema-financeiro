const { randomUUID } = require('crypto');
const { withData, readOnly } = require('../db/storage');

const roundCurrency = (value) => Math.round(Number(value || 0) * 100) / 100;

const ensureArray = (input) => {
  if (!input) return [];
  if (Array.isArray(input)) return input;
  return String(input)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
};

const normalizeDigits = (value) => String(value || '').replace(/\D/g, '');
const normalizeText = (value) => String(value || '').trim().toLowerCase();

const listLoans = async (filters = {}) => {
  const {
    fullName,
    cpf,
    rg,
    serverType,
    linkedAgency,
    paymentDateFrom,
    paymentDateTo,
    createdFrom,
    createdTo,
    partnerIds,
    birthDate,
    minAmount,
    maxAmount,
  } = filters;

  const partnersFilter = ensureArray(partnerIds).map((id) => id.toLowerCase());
  const hasPartnersFilter = partnersFilter.length > 0;
  const normalizedName = normalizeText(fullName);
  const normalizedCpf = normalizeDigits(cpf);
  const normalizedRg = normalizeDigits(rg);
  const normalizedBirth = birthDate ? String(birthDate) : '';
  const minValue = minAmount !== undefined && minAmount !== '' ? Number(minAmount) : null;
  const maxValue = maxAmount !== undefined && maxAmount !== '' ? Number(maxAmount) : null;

  return readOnly((data) =>
    (data.loans || [])
      .slice()
      .filter((loan) => {
        if (normalizedName && !loan.fullName.toLowerCase().includes(normalizedName)) {
          return false;
        }
        if (normalizedCpf && !normalizeDigits(loan.cpf).includes(normalizedCpf)) {
          return false;
        }
        if (normalizedRg && !normalizeDigits(loan.rg).includes(normalizedRg)) {
          return false;
        }
        if (serverType && loan.serverType !== serverType) {
          return false;
        }
        if (linkedAgency && loan.linkedAgency !== linkedAgency) {
          return false;
        }
        if (normalizedBirth && loan.birthDate !== normalizedBirth) {
          return false;
        }
        if (minValue !== null && Number(loan.loanAmount) < minValue) {
          return false;
        }
        if (maxValue !== null && Number(loan.loanAmount) > maxValue) {
          return false;
        }
        if (hasPartnersFilter) {
          const selected = (loan.partners || []).map((partner) => partner.id.toLowerCase());
          const matches = partnersFilter.every((partnerId) => selected.includes(partnerId));
          if (!matches) return false;
        }
        if (paymentDateFrom || paymentDateTo) {
          const payment = loan.paymentDate ? new Date(loan.paymentDate).getTime() : null;
          if (!payment) return false;
          if (paymentDateFrom) {
            const start = new Date(paymentDateFrom).getTime();
            if (payment < start) return false;
          }
          if (paymentDateTo) {
            const end = new Date(paymentDateTo).getTime();
            if (payment > end) return false;
          }
        }
        if (createdFrom || createdTo) {
          const created = new Date(loan.createdAt).getTime();
          if (createdFrom) {
            const start = new Date(createdFrom).getTime();
            if (created < start) return false;
          }
          if (createdTo) {
            const end = new Date(createdTo).getTime();
            if (created > end) return false;
          }
        }
        return true;
      })
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)),
  );
};

const computeDistribution = (loanAmount, partners = []) => {
  const principal = roundCurrency(loanAmount);
  const totalAmount = roundCurrency(principal * 1.3);
  const profitAmount = roundCurrency(totalAmount - principal);
  const participantCount = Math.max(1, (partners || []).length + 1);
  const partnerShare = roundCurrency(profitAmount / participantCount);
  const adminShare = roundCurrency(profitAmount - partnerShare * (partners?.length || 0));
  return {
    principal,
    totalAmount,
    profitAmount,
    partnerShare,
    adminShare,
  };
};

const createLoan = async (payload = {}) => {
  const {
    fullName,
    cpf,
    rg,
    birthDate,
    serverType,
    linkedAgency,
    paymentDate,
    loanAmount,
    partners: partnerIds = [],
    address = {},
    contact = {},
    notes = '',
  } = payload;

  const normalizedName = String(fullName || '').trim();
  if (!normalizedName) {
    const error = new Error('Nome completo é obrigatório.');
    error.status = 400;
    throw error;
  }
  const numericAmount = Number(loanAmount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    const error = new Error('Valor do empréstimo inválido.');
    error.status = 400;
    throw error;
  }

  return withData((data) => {
    const availablePartners = Array.isArray(data.partners) ? data.partners : [];
    const selectedPartners = ensureArray(partnerIds)
      .map((id) => availablePartners.find((partner) => partner.id === id))
      .filter(Boolean);

    const distribution = computeDistribution(numericAmount, selectedPartners);

    const loan = {
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      fullName: normalizedName,
      cpf: String(cpf || '').trim(),
      rg: String(rg || '').trim(),
      birthDate: birthDate ? String(birthDate) : '',
      serverType: serverType ? String(serverType) : '',
      linkedAgency: linkedAgency ? String(linkedAgency) : '',
      paymentDate: paymentDate ? String(paymentDate) : '',
      loanAmount: distribution.principal,
      totalAmount: distribution.totalAmount,
      profitAmount: distribution.profitAmount,
      adminShare: distribution.adminShare,
      partnerShare: distribution.partnerShare,
      partners: selectedPartners.map((partner) => ({
        id: partner.id,
        name: partner.name,
        share: distribution.partnerShare,
      })),
      address: {
        zipCode: String(address.zipCode || '').trim(),
        street: String(address.street || '').trim(),
        number: String(address.number || '').trim(),
        neighborhood: String(address.neighborhood || '').trim(),
        city: String(address.city || '').trim(),
        state: String(address.state || '').trim(),
        complement: String(address.complement || '').trim(),
      },
      contact: {
        phone: String(contact.phone || '').trim(),
        email: String(contact.email || '').trim(),
      },
      notes: String(notes || '').trim(),
    };

    if (!Array.isArray(data.loans)) {
      data.loans = [];
    }

    data.loans.push(loan);
    return loan;
  });
};

const findLoanById = async (id) => {
  if (!id) return null;
  return readOnly((data) => (data.loans || []).find((loan) => loan.id === id) || null);
};

module.exports = {
  listLoans,
  createLoan,
  findLoanById,
  computeDistribution,
};
