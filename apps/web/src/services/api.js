// Em: apps/web/src/services/api.js

import axios from 'axios';

let apiClient = null;

// Função para avisar a aplicação que o usuário foi deslogado (útil)
const dispatchUnauthorizedEvent = () => {
  const event = new CustomEvent('auth:unauthorized');
  window.dispatchEvent(event);
};

export const initApiClient = (baseURL) => {
  apiClient = axios.create({
    baseURL
  });

  // O interceptor de RESPOSTA continua útil para tratar o logout globalmente
  apiClient.interceptors.response.use(
    (response) => response,
    (error) => {
      if (error.response?.status === 401) {
        dispatchUnauthorizedEvent();
      }
      return Promise.reject(error);
    }
  );
};

export const getApiClient = () => {
  if (!apiClient) {
    throw new Error('API client não inicializado. Chame initApiClient primeiro.');
  }
  return apiClient;
};

// A correção principal que garante o envio do token
export const setAuthToken = (token) => {
  if (!apiClient) return;

  if (token) {
    // Define o cabeçalho PADRÃO para todas as requisições futuras
    apiClient.defaults.headers.common['Authorization'] = `Bearer ${token}`;
  } else {
    // Remove o cabeçalho se o token for nulo (logout)
    delete apiClient.defaults.headers.common['Authorization'];
  }
};
