import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { AuthProvider } from './stores/auth.jsx';
import { initApiClient } from './services/api';
import './styles/tailwind.css';

const baseURL =
  (import.meta.env && import.meta.env.VITE_API_URL) ||
  document.documentElement.dataset.apiBaseUrl ||
  `${window.location.origin.replace(/\/$/, '')}/api`;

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
