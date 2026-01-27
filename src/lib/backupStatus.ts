// ============= SISTEMA DE STATUS DE BACKUP =============

const STORAGE_KEY_BACKUP_STATUS = 'app_backup_atualizado';

/**
 * Verifica se o backup está atualizado (não houve alterações desde o último backup)
 */
export function isBackupUpToDate(): boolean {
  try {
    const status = localStorage.getItem(STORAGE_KEY_BACKUP_STATUS);
    // Se não existe, considera como atualizado (sistema limpo)
    return status === null || status === 'true';
  } catch {
    return true;
  }
}

/**
 * Marca o backup como desatualizado (houve alterações nos dados)
 */
export function markBackupOutdated(): void {
  try {
    localStorage.setItem(STORAGE_KEY_BACKUP_STATUS, 'false');
  } catch {
    console.error('Erro ao marcar backup como desatualizado');
  }
}

/**
 * Marca o backup como atualizado (backup foi realizado)
 */
export function markBackupUpdated(): void {
  try {
    localStorage.setItem(STORAGE_KEY_BACKUP_STATUS, 'true');
  } catch {
    console.error('Erro ao marcar backup como atualizado');
  }
}
