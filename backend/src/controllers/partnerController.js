const { sendJson, sendError } = require('../utils/response');
const { listPartners, createPartner } = require('../services/partnerService');

const list = async (req, res) => {
  const partners = await listPartners();
  sendJson(res, 200, { success: true, partners });
};

const create = async (req, res) => {
  try {
    const { name } = req.body || {};
    const partner = await createPartner({ name });
    sendJson(res, 201, { success: true, partner });
  } catch (error) {
    const status = error.status || 500;
    sendError(res, status, error.message || 'Não foi possível cadastrar o parceiro.');
  }
};

module.exports = {
  list,
  create,
};
