import { getApiClient } from './api.js';

export const fetchLoans = async (params = {}) => {
  const api = getApiClient();
  const response = await api.get('/loans', { params });
  return response.data.data;
};

export const createLoan = async (payload) => {
  const api = getApiClient();
  const response = await api.post('/loans', payload);
  return response.data.data;
};

export const updateLoan = async (id, payload) => {
  const api = getApiClient();
  const response = await api.put(`/loans/${id}`, payload);
  return response.data.data;
};

export const updateLoanStatus = async (id, status) => {
  const api = getApiClient();
  const response = await api.patch(`/loans/${id}/status`, { status });
  return response.data.data;
};

export const getLoanDetails = async (id) => {
  const api = getApiClient();
  const response = await api.get(`/loans/${id}`);
  return response.data.data;
};

export const createOccurrence = async (id, payload) => {
  const api = getApiClient();
  const response = await api.post(`/loans/${id}/occurrences`, payload);
  return response.data.data;
};

export const cancelLoan = async (id) => {
  const api = getApiClient();
  const response = await api.post(`/loans/${id}/cancel`);
  return response.data.data;
};

export const downloadDocument = async (id, type, params = {}) => {
  const api = getApiClient();
  const response = await api.get(`/loans/${id}/documents/${type}`, {
    params,
    responseType: 'blob'
  });
  const blob = new Blob([response.data], { type: 'application/pdf' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  const disposition = response.headers['content-disposition'];
  let filename = `${type}_${id}.pdf`;
  if (disposition) {
    const match = disposition.match(/filename="?([^";]+)"?/);
    if (match) filename = match[1];
  }
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  link.parentNode.removeChild(link);
  window.URL.revokeObjectURL(url);
};
