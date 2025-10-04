import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { AuthProvider } from './stores/auth.jsx';
import { initApiClient } from './services/api';
import './styles/tailwind.css';

const resolveApiBaseUrl = () => {
  if (import.meta.env?.VITE_API_URL) {
    return import.meta.env.VITE_API_URL;
  }

  if (document.documentElement.dataset.apiBaseUrl) {
    return document.documentElement.dataset.apiBaseUrl;
  }

  const { hostname } = window.location;

  if (hostname === 'localhost' || hostname === '127.0.0.1') {
    return 'http://localhost:4000';
  }

  return `${window.location.origin.replace(/\/$/, '')}/api`;
};

const baseURL = resolveApiBaseUrl();

initApiClient(baseURL);

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider apiBaseUrl={baseURL}>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
