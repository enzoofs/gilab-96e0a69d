// ============= CONTEXTO DE STATUS DE BACKUP =============

import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { isBackupUpToDate, markBackupOutdated as markOutdatedStorage, markBackupUpdated as markUpdatedStorage } from '@/lib/backupStatus';

interface BackupContextType {
  backupAtualizado: boolean;
  markOutdated: () => void;
  markUpdated: () => void;
}

const BackupContext = createContext<BackupContextType | undefined>(undefined);

export function BackupProvider({ children }: { children: ReactNode }) {
  const [backupAtualizado, setBackupAtualizado] = useState(() => isBackupUpToDate());

  // Sincronizar com localStorage
  useEffect(() => {
    const handleStorageChange = () => {
      setBackupAtualizado(isBackupUpToDate());
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  // Listener para beforeunload
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!isBackupUpToDate()) {
        e.preventDefault();
        e.returnValue = 'Você possui alterações não salvas. Deseja sair sem fazer backup?';
        return e.returnValue;
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  const markOutdated = useCallback(() => {
    markOutdatedStorage();
    setBackupAtualizado(false);
  }, []);

  const markUpdated = useCallback(() => {
    markUpdatedStorage();
    setBackupAtualizado(true);
  }, []);

  return (
    <BackupContext.Provider value={{ backupAtualizado, markOutdated, markUpdated }}>
      {children}
    </BackupContext.Provider>
  );
}

export function useBackup() {
  const context = useContext(BackupContext);
  if (context === undefined) {
    throw new Error('useBackup must be used within a BackupProvider');
  }
  return context;
}
