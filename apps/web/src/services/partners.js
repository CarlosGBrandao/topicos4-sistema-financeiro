import { getApiClient } from './api.js';

export const fetchPartners = async (params = {}) => {
  const api = getApiClient();
  const response = await api.get('/partners', { params });
  return response.data.data;
};

export const createPartner = async (payload) => {
  const api = getApiClient();
  const response = await api.post('/partners', payload);
  return response.data.data;
};

export const updatePartner = async (id, payload) => {
  const api = getApiClient();
  const response = await api.put(`/partners/${id}`, payload);
  return response.data.data;
};

export const togglePartnerActive = async (id) => {
  const api = getApiClient();
  const response = await api.patch(`/partners/${id}/active`);
  return response.data.data;
};

export const deletePartner = async (id) => {
  const api = getApiClient();
  await api.delete(`/partners/${id}`);
};
