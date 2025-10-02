import axios from 'axios';

let apiClient = null;
let authToken = null;

export const initApiClient = (baseURL) => {
  apiClient = axios.create({
    baseURL,
    withCredentials: false
  });

  apiClient.interceptors.request.use((config) => {
    if (authToken) {
      config.headers.Authorization = `Bearer ${authToken}`;
    }
    return config;
  });

  apiClient.interceptors.response.use(
    (response) => response,
    (error) => {
      if (error.response?.status === 401) {
        window.dispatchEvent(new CustomEvent('auth:unauthorized'));
      }
      return Promise.reject(error);
    }
  );

  return apiClient;
};

export const getApiClient = () => {
  if (!apiClient) {
    throw new Error('API client not initialized');
  }
  return apiClient;
};

export const setAuthToken = (token) => {
  authToken = token;
};
