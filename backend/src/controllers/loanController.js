const url = require('url');
const { sendJson, sendError } = require('../utils/response');
const { listLoans, createLoan } = require('../services/loanService');

const list = async (req, res) => {
  const { query } = url.parse(req.url, true);
  const loans = await listLoans(query || {});
  sendJson(res, 200, { success: true, loans });
};

const create = async (req, res) => {
  try {
    const loan = await createLoan(req.body || {});
    sendJson(res, 201, { success: true, loan });
  } catch (error) {
    const status = error.status || 500;
    sendError(res, status, error.message || 'Não foi possível registrar o empréstimo.');
  }
};

module.exports = {
  list,
  create,
};
