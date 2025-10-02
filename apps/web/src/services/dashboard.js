import { getApiClient } from './api.js';

export const fetchDashboardSummary = async () => {
  const api = getApiClient();
  const response = await api.get('/dashboard/summary');
  return response.data.data;
};
