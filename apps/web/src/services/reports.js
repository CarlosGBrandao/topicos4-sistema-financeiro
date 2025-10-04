import { getApiClient } from './api.js';

const downloadBlob = async (url, params = {}, filenameFallback) => {
  const api = getApiClient();
  const response = await api.get(url, { params, responseType: 'blob' });
  const blob = new Blob([response.data], { type: response.headers['content-type'] || 'application/octet-stream' });
  const urlObject = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  const disposition = response.headers['content-disposition'];
  let filename = filenameFallback;
  if (disposition) {
    const match = disposition.match(/filename="?([^";]+)"?/i);
    if (match) filename = match[1];
  }
  link.href = urlObject;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  link.parentNode.removeChild(link);
  window.URL.revokeObjectURL(urlObject);
};

export const fetchDividendsReport = async (params = {}) => {
  const api = getApiClient();
  const response = await api.get('/reports/dividends', { params });
  return response.data.data;
};

export const printDividendsReport = (params = {}) =>
  downloadBlob('/reports/dividends/print', params, 'relatorio_dividendos.pdf');

export const exportDividendsCsv = (params = {}) =>
  downloadBlob('/reports/dividends/export', params, 'relatorio_dividendos.csv');

export const fetchLoansReport = async (params = {}) => {
  const api = getApiClient();
  const response = await api.get('/reports/loans', { params });
  return response.data.data;
};

export const printLoansReport = (params = {}) =>
  downloadBlob('/reports/loans/print', params, 'relatorio_emprestimos.pdf');

export const exportLoansCsv = (params = {}) =>
  downloadBlob('/reports/loans/export', params, 'relatorio_emprestimos.csv');
