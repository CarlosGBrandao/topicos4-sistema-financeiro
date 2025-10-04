import { getApiClient } from './api.js';

export const fetchCeos = async () => {
  const api = getApiClient();
  const response = await api.get('/me/ceos');
  return response.data.data;
};
