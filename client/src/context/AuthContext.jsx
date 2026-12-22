import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../api/client';
import { TRANSLATIONS } from '../utils/i18n';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('carequeue_token'));
  const [loading, setLoading] = useState(true);
  const [lang, setLangState] = useState(() => localStorage.getItem('carequeue_lang') || 'en');

  const setLang = useCallback((nextLang) => {
    setLangState(nextLang);
    localStorage.setItem('carequeue_lang', nextLang);
  }, []);

  const refreshUser = useCallback(async () => {
    const saved = localStorage.getItem('carequeue_token');
    if (!saved) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
      if (data.user.preferredLanguage && !localStorage.getItem('carequeue_lang')) {
        setLangState(data.user.preferredLanguage);
      }
    } catch {
      localStorage.removeItem('carequeue_token');
      setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('carequeue_token', data.token);
    setToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const register = async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    localStorage.setItem('carequeue_token', data.token);
    setToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const logout = () => {
    localStorage.removeItem('carequeue_token');
    setToken(null);
    setUser(null);
  };

  const t = TRANSLATIONS[lang] || TRANSLATIONS.en;

  return (
    <AuthContext.Provider
      value={{ user, setUser, token, loading, login, register, logout, refreshUser, lang, setLang, t }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
