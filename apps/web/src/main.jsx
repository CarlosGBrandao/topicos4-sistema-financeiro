import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { AuthProvider } from './stores/auth.jsx';
import './styles/tailwind.css';

const apiBase = document.documentElement.dataset.apiBaseUrl || 'http://localhost:4000';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider apiBaseUrl={apiBase}>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
