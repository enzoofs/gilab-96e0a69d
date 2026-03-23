// ============= CONTEXTO DE AUTENTICAÇÃO =============

import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import type { User } from '@/types';
import {
  login as authLogin,
  logout as authLogout,
  getCurrentUser,
  checkSession,
  hasNoUsers,
} from '@/lib/auth';
import { getConfig, extendSession, addLog } from '@/lib/storage';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  sessionExpiry: Date | null;
  sessionExpired: boolean;
  needsFirstUser: boolean;
  login: (username: string, password: string) => Promise<{ success: boolean; message: string }>;
  logout: () => void;
  refreshSession: () => void;
  checkAuth: () => void;
  confirmExpiredLogout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sessionExpiry, setSessionExpiry] = useState<Date | null>(null);
  const [needsFirstUser, setNeedsFirstUser] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);

  const checkAuth = useCallback(() => {
    const { valid, user: currentUser, expiresAt } = checkSession();
    
    if (valid && currentUser) {
      setUser(currentUser);
      setSessionExpiry(expiresAt ? new Date(expiresAt) : null);
    } else {
      // Only auto-clear if no user was set (initial load)
      if (!user) {
        setUser(null);
        setSessionExpiry(null);
      }
    }
    
    setNeedsFirstUser(hasNoUsers());
    setIsLoading(false);
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  // Verifica sessão a cada minuto
  useEffect(() => {
    if (!user) return;
    
    const interval = setInterval(() => {
      const { valid } = checkSession();
      if (!valid) {
        // Don't auto-logout — show modal instead
        setSessionExpired(true);
      }
    }, 60000);
    
    return () => clearInterval(interval);
  }, [user]);

  // Detector de atividade para renovar sessão
  useEffect(() => {
    if (!user || sessionExpired) return;
    
    const config = getConfig();
    
    const handleActivity = () => {
      extendSession(config.timeoutMinutos);
      setSessionExpiry(new Date(Date.now() + config.timeoutMinutos * 60 * 1000));
    };
    
    window.addEventListener('mousedown', handleActivity);
    window.addEventListener('keydown', handleActivity);
    window.addEventListener('touchstart', handleActivity);
    
    return () => {
      window.removeEventListener('mousedown', handleActivity);
      window.removeEventListener('keydown', handleActivity);
      window.removeEventListener('touchstart', handleActivity);
    };
  }, [user, sessionExpired]);

  const login = async (username: string, password: string): Promise<{ success: boolean; message: string }> => {
    const result = await authLogin(username, password);
    
    if (result.success && result.user) {
      setUser(result.user);
      const config = getConfig();
      setSessionExpiry(new Date(Date.now() + config.timeoutMinutos * 60 * 1000));
      setNeedsFirstUser(false);
      setSessionExpired(false);
    }
    
    return { success: result.success, message: result.message };
  };

  const logout = () => {
    if (user) {
      authLogout(user.id, user.nome);
    }
    setUser(null);
    setSessionExpiry(null);
    setSessionExpired(false);
  };

  const confirmExpiredLogout = () => {
    if (user) {
      authLogout(user.id, user.nome);
    }
    setUser(null);
    setSessionExpiry(null);
    setSessionExpired(false);
  };

  const refreshSession = () => {
    if (user) {
      const config = getConfig();
      extendSession(config.timeoutMinutos);
      setSessionExpiry(new Date(Date.now() + config.timeoutMinutos * 60 * 1000));
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        sessionExpiry,
        sessionExpired,
        needsFirstUser,
        login,
        logout,
        refreshSession,
        checkAuth,
        confirmExpiredLogout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
