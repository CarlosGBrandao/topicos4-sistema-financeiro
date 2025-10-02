import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { initApiClient, getApiClient, setAuthToken } from '../services/api.js';

const AuthContext = createContext(null);

const TOKEN_KEY = 'amigao_token';

export const AuthProvider = ({ children, apiBaseUrl }) => {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    initApiClient(apiBaseUrl);
  }, [apiBaseUrl]);

  useEffect(() => {
    setAuthToken(token);
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    const fetchProfile = async () => {
      try {
        const api = getApiClient();
        const response = await api.get('/me');
        setUser(response.data.data);
      } catch (error) {
        console.error(error);
        localStorage.removeItem(TOKEN_KEY);
        setToken(null);
      } finally {
        setLoading(false);
      }
    };

    fetchProfile();
  }, [token]);

  useEffect(() => {
    const onUnauthorized = () => {
      logout();
    };
    window.addEventListener('auth:unauthorized', onUnauthorized);
    return () => window.removeEventListener('auth:unauthorized', onUnauthorized);
  }, []);

  const login = async (credentials) => {
    const api = getApiClient();
    setLoading(true);
    try {
      const response = await api.post('/auth/login', credentials);
      const receivedToken = response.data.data.token;
      localStorage.setItem(TOKEN_KEY, receivedToken);
      setToken(receivedToken);
      setAuthToken(receivedToken);
      const profile = await api.get('/me');
      setUser(profile.data.data);
      return profile.data.data;
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
  };

  const value = useMemo(
    () => ({ token, user, loading, login, logout, isAuthenticated: Boolean(user) }),
    [token, user, loading]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};
