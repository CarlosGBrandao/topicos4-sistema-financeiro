import axios from 'axios';

let apiClient = null;

const dispatchUnauthorizedEvent = () => {
  const event = new CustomEvent('auth:unauthorized');
  window.dispatchEvent(event);
};

export const initApiClient = (baseURL) => {
  apiClient = axios.create({ baseURL });
  apiClient.interceptors.response.use(
    (response) => response,
    (error) => {
      if (error.response?.status === 401) dispatchUnauthorizedEvent();
      return Promise.reject(error);
    }
  );
};

export const getApiClient = () => {
  if (!apiClient) throw new Error('API client não inicializado. Chame initApiClient primeiro.');
  return apiClient;
};

export const setAuthToken = (token) => {
  if (!apiClient) return;
  if (token) apiClient.defaults.headers.common['Authorization'] = `Bearer ${token}`;
  else delete apiClient.defaults.headers.common['Authorization'];
};
