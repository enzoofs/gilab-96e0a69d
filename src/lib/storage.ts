// ============= SISTEMA DE ARMAZENAMENTO LOCAL =============

import { v4 as uuidv4 } from 'uuid';
import type {
  User,
  Instrument,
  Calibration,
  Movement,
  Maintenance,
  MaintenanceRecord,
  LogEntry,
  AppConfig,
  BackupData,
  LogAction,
  Location,
  Exchange,
  InstrumentType,
  AuditSession,
  AuditItem
} from '@/types';

// Chaves do localStorage
const STORAGE_KEYS = {
  USUARIOS: 'app_usuarios',
  INSTRUMENTOS: 'app_instrumentos',
  CALIBRACOES: 'app_calibracoes',
  MOVIMENTACOES: 'app_movimentacoes',
  MANUTENCOES: 'app_manutencoes',
  MANUTENCOES_RECORDS: 'app_manutencoes_records',
  LOGS: 'app_logs',
  CONFIG: 'app_config',
  SESSION: 'app_session',
  LOCAIS: 'app_locais',
  TROCAS: 'app_trocas',
  TIPOS_INSTRUMENTO: 'app_tipos_instrumento',
  AUDITORIAS: 'app_auditorias',
  AUDITORIA_ITENS: 'app_auditoria_itens',
} as const;

// Configuração padrão do sistema
const DEFAULT_CONFIG: AppConfig = {
  versaoSistema: '1.0.0',
  timeoutMinutos: 40,
  backupAutomaticoAtivo: false,
  backupFrequenciaDias: 7,
  primeiroAcessoMostrado: false,
};

// Helper local (evita ciclo com lib/calibration.ts)
function _isMesaInspecaoByName(nome?: string): boolean {
  if (!nome) return false;
  const n = nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  return n.includes('mesa de inspecao') || n.includes('mesa inspecao');
}

// ============= FUNÇÕES AUXILIARES =============

export function generateId(): string {
  return uuidv4();
}

function getFromStorage<T>(key: string, defaultValue: T): T {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : defaultValue;
  } catch {
    return defaultValue;
  }
}

function saveToStorage<T>(key: string, data: T): void {
  localStorage.setItem(key, JSON.stringify(data));
}

// ============= USUÁRIOS =============

export function getUsers(): User[] {
  return getFromStorage<User[]>(STORAGE_KEYS.USUARIOS, []);
}

export function saveUsers(users: User[]): void {
  saveToStorage(STORAGE_KEYS.USUARIOS, users);
}

export function getUserById(id: string): User | undefined {
  return getUsers().find(u => u.id === id);
}

export function getUserByUsername(username: string): User | undefined {
  return getUsers().find(u => u.usuario.toLowerCase() === username.toLowerCase());
}

export function addUser(user: User): void {
  const users = getUsers();
  users.push(user);
  saveUsers(users);
}

export function updateUser(id: string, updates: Partial<User>): void {
  const users = getUsers();
  const index = users.findIndex(u => u.id === id);
  if (index !== -1) {
    users[index] = { ...users[index], ...updates };
    saveUsers(users);
  }
}

export function hasUsers(): boolean {
  return getUsers().length > 0;
}

// ============= INSTRUMENTOS =============

export function getInstruments(): Instrument[] {
  const instruments = getFromStorage<Instrument[]>(STORAGE_KEYS.INSTRUMENTOS, []);
  // Migration: ensure all instruments have categoriaItem
  return instruments.map(i => ({
    ...i,
    categoriaItem: i.categoriaItem || 'instrumento',
  }));
}

export function saveInstruments(instruments: Instrument[]): void {
  saveToStorage(STORAGE_KEYS.INSTRUMENTOS, instruments);
}

export function getInstrumentById(id: string): Instrument | undefined {
  return getInstruments().find(i => i.id === id);
}

export function getInstrumentByTag(tag: string): Instrument | undefined {
  return getInstruments().find(i => i.tag.toLowerCase() === tag.toLowerCase());
}

export function addInstrument(instrument: Instrument): void {
  const instruments = getInstruments();
  instruments.push(instrument);
  saveInstruments(instruments);
}

/**
 * Adiciona múltiplos instrumentos de uma vez (batch)
 * Mais eficiente e seguro que chamar addInstrument individualmente
 */
export function addInstrumentsBatch(newInstruments: Instrument[]): { saved: number; total: number } {
  if (newInstruments.length === 0) {
    return { saved: 0, total: 0 };
  }
  
  const beforeCount = getInstruments().length;
  const instruments = getInstruments();
  instruments.push(...newInstruments);
  saveInstruments(instruments);
  
  // Validação pós-salvamento
  const afterCount = getInstruments().length;
  const expectedCount = beforeCount + newInstruments.length;
  
  return { 
    saved: afterCount - beforeCount, 
    total: newInstruments.length 
  };
}

export function updateInstrument(id: string, updates: Partial<Instrument>): void {
  const instruments = getInstruments();
  const index = instruments.findIndex(i => i.id === id);
  if (index !== -1) {
    instruments[index] = { ...instruments[index], ...updates, dataAtualizacao: new Date().toISOString() };
    saveInstruments(instruments);
  }
}

export function deleteInstrument(id: string): void {
  const instruments = getInstruments().filter(i => i.id !== id);
  saveInstruments(instruments);
}

// ============= CALIBRAÇÕES =============

export function getCalibrations(): Calibration[] {
  return getFromStorage<Calibration[]>(STORAGE_KEYS.CALIBRACOES, []);
}

export function saveCalibrations(calibrations: Calibration[]): void {
  saveToStorage(STORAGE_KEYS.CALIBRACOES, calibrations);
}

export function getCalibrationsByInstrument(instrumentId: string): Calibration[] {
  return getCalibrations().filter(c => c.instrumentoId === instrumentId);
}

export function getLastCalibration(instrumentId: string): Calibration | undefined {
  const calibrations = getCalibrationsByInstrument(instrumentId);
  return calibrations.sort((a, b) => 
    new Date(b.dataCalibracao).getTime() - new Date(a.dataCalibracao).getTime()
  )[0];
}

export function addCalibration(calibration: Calibration): void {
  const calibrations = getCalibrations();
  calibrations.push(calibration);
  saveCalibrations(calibrations);
}

/**
 * Adiciona múltiplas calibrações de uma vez (batch)
 * Mais eficiente e seguro que chamar addCalibration individualmente
 */
export function addCalibrationsBatch(newCalibrations: Calibration[]): { saved: number; total: number } {
  if (newCalibrations.length === 0) {
    return { saved: 0, total: 0 };
  }
  
  const beforeCount = getCalibrations().length;
  const calibrations = getCalibrations();
  calibrations.push(...newCalibrations);
  saveCalibrations(calibrations);
  
  // Validação pós-salvamento
  const afterCount = getCalibrations().length;
  
  return { 
    saved: afterCount - beforeCount, 
    total: newCalibrations.length 
  };
}

export function updateCalibration(id: string, updates: Partial<Calibration>): void {
  const calibrations = getCalibrations();
  const index = calibrations.findIndex(c => c.id === id);
  if (index !== -1) {
    calibrations[index] = { ...calibrations[index], ...updates };
    saveCalibrations(calibrations);
  }
}

export function deleteCalibration(id: string): void {
  const calibrations = getCalibrations().filter(c => c.id !== id);
  saveCalibrations(calibrations);
}

// ============= MOVIMENTAÇÕES =============

export function getMovements(): Movement[] {
  return getFromStorage<Movement[]>(STORAGE_KEYS.MOVIMENTACOES, []);
}

export function saveMovements(movements: Movement[]): void {
  saveToStorage(STORAGE_KEYS.MOVIMENTACOES, movements);
}

export function getMovementsByInstrument(instrumentId: string): Movement[] {
  return getMovements().filter(m => m.instrumentoId === instrumentId);
}

export function getOpenMovement(instrumentId: string): Movement | undefined {
  return getMovements().find(m => m.instrumentoId === instrumentId && !m.dataDevolucao);
}

export function addMovement(movement: Movement): void {
  const movements = getMovements();
  movements.push(movement);
  saveMovements(movements);
}

export function updateMovement(id: string, updates: Partial<Movement>): void {
  const movements = getMovements();
  const index = movements.findIndex(m => m.id === id);
  if (index !== -1) {
    movements[index] = { ...movements[index], ...updates };
    saveMovements(movements);
  }
}

// ============= MANUTENÇÕES (LEGADO) =============

export function getMaintenances(): Maintenance[] {
  return getFromStorage<Maintenance[]>(STORAGE_KEYS.MANUTENCOES, []);
}

export function saveMaintenances(maintenances: Maintenance[]): void {
  saveToStorage(STORAGE_KEYS.MANUTENCOES, maintenances);
}

export function getMaintenancesByInstrument(instrumentId: string): Maintenance[] {
  return getMaintenances().filter(m => m.instrumentoId === instrumentId);
}

export function addMaintenance(maintenance: Maintenance): void {
  const maintenances = getMaintenances();
  maintenances.push(maintenance);
  saveMaintenances(maintenances);
}

export function updateMaintenance(id: string, updates: Partial<Maintenance>): void {
  const maintenances = getMaintenances();
  const index = maintenances.findIndex(m => m.id === id);
  if (index !== -1) {
    maintenances[index] = { ...maintenances[index], ...updates };
    saveMaintenances(maintenances);
  }
}

// ============= MANUTENÇÕES RECORDS (NOVO FLUXO) =============

export function getMaintenanceRecords(): MaintenanceRecord[] {
  return getFromStorage<MaintenanceRecord[]>(STORAGE_KEYS.MANUTENCOES_RECORDS, []);
}

export function saveMaintenanceRecords(records: MaintenanceRecord[]): void {
  saveToStorage(STORAGE_KEYS.MANUTENCOES_RECORDS, records);
}

export function getMaintenanceRecordsByInstrument(instrumentId: string): MaintenanceRecord[] {
  return getMaintenanceRecords().filter(m => m.instrumentoId === instrumentId);
}

export function getOpenMaintenanceByInstrument(instrumentId: string): MaintenanceRecord | undefined {
  return getMaintenanceRecords().find(m => m.instrumentoId === instrumentId && m.statusManutencao === 'aberta');
}

export function addMaintenanceRecord(record: MaintenanceRecord): void {
  const records = getMaintenanceRecords();
  records.push(record);
  saveMaintenanceRecords(records);
}

export function updateMaintenanceRecord(id: string, updates: Partial<MaintenanceRecord>): void {
  const records = getMaintenanceRecords();
  const index = records.findIndex(m => m.id === id);
  if (index !== -1) {
    records[index] = { ...records[index], ...updates, dataAtualizacao: new Date().toISOString() };
    saveMaintenanceRecords(records);
  }
}

export function getMaintenanceRecordById(id: string): MaintenanceRecord | undefined {
  return getMaintenanceRecords().find(m => m.id === id);
}


// ============= LOGS =============

export function getLogs(): LogEntry[] {
  return getFromStorage<LogEntry[]>(STORAGE_KEYS.LOGS, []);
}

export function saveLogs(logs: LogEntry[]): void {
  saveToStorage(STORAGE_KEYS.LOGS, logs);
}

const MAX_LOGS = 10000;

export function addLog(
  acao: LogAction,
  detalhes: string,
  usuarioNome: string,
  usuarioId: string,
  instrumentoId?: string
): void {
  const log: LogEntry = {
    id: generateId(),
    timestamp: new Date().toISOString(),
    usuarioNome,
    usuarioId,
    acao,
    detalhes,
    instrumentoId,
  };
  const logs = getLogs();
  logs.push(log);
  // Cap at MAX_LOGS
  if (logs.length > MAX_LOGS) {
    logs.splice(0, logs.length - MAX_LOGS);
  }
  saveLogs(logs);
}

// Enhanced log function with full metadata
export interface AddLogEventParams {
  action: LogAction;
  module: import('@/types').LogModule;
  details: string;
  entityType?: import('@/types').LogEntityType;
  entityId?: string;
  entityCode?: string;
  severity?: import('@/types').LogSeverity;
  diff?: import('@/types').LogDiffEntry[];
  meta?: Record<string, unknown>;
  // User info - if not provided, must be passed
  userName: string;
  userId: string;
  userRole?: string;
}

export function addLogEvent(params: AddLogEventParams): void {
  const log: LogEntry = {
    id: generateId(),
    timestamp: new Date().toISOString(),
    usuarioNome: params.userName,
    usuarioId: params.userId,
    usuarioRole: params.userRole,
    acao: params.action,
    detalhes: params.details,
    module: params.module,
    entityType: params.entityType,
    entityId: params.entityId,
    entityCode: params.entityCode,
    severity: params.severity || 'info',
    diff: params.diff,
    meta: params.meta,
    instrumentoId: params.entityType === 'instrumento' ? params.entityId : undefined,
  };
  const logs = getLogs();
  logs.push(log);
  if (logs.length > MAX_LOGS) {
    logs.splice(0, logs.length - MAX_LOGS);
  }
  saveLogs(logs);
}

// ============= CONFIGURAÇÕES =============

export function getConfig(): AppConfig {
  const stored = getFromStorage<Partial<AppConfig>>(STORAGE_KEYS.CONFIG, {});
  // Force-migrate: if stored timeout is old default (15), upgrade to new default (40)
  if (stored.timeoutMinutos && stored.timeoutMinutos <= 15) {
    stored.timeoutMinutos = DEFAULT_CONFIG.timeoutMinutos;
  }
  return { ...DEFAULT_CONFIG, ...stored };
}

export function saveConfig(config: AppConfig): void {
  saveToStorage(STORAGE_KEYS.CONFIG, config);
}

export function updateConfig(updates: Partial<AppConfig>): void {
  const config = getConfig();
  saveConfig({ ...config, ...updates });
}

// ============= SESSÃO =============

export function getSession(): { userId: string; expiry: string } | null {
  return getFromStorage<{ userId: string; expiry: string } | null>(STORAGE_KEYS.SESSION, null);
}

export function saveSession(userId: string, expiryMinutes: number): void {
  const expiry = new Date(Date.now() + expiryMinutes * 60 * 1000).toISOString();
  saveToStorage(STORAGE_KEYS.SESSION, { userId, expiry });
}

export function clearSession(): void {
  localStorage.removeItem(STORAGE_KEYS.SESSION);
}

export function isSessionValid(): boolean {
  const session = getSession();
  if (!session) return false;
  return new Date(session.expiry) > new Date();
}

export function extendSession(expiryMinutes: number): void {
  const session = getSession();
  if (session) {
    saveSession(session.userId, expiryMinutes);
  }
}

// ============= BACKUP =============

// ============= LOCAIS =============

export function getLocations(): Location[] {
  return getFromStorage<Location[]>(STORAGE_KEYS.LOCAIS, []);
}

export function saveLocations(locations: Location[]): void {
  saveToStorage(STORAGE_KEYS.LOCAIS, locations);
}

export function getLocationById(id: string): Location | undefined {
  return getLocations().find(l => l.id === id);
}

export function getLocationByName(nome: string): Location | undefined {
  return getLocations().find(l => l.nome.toLowerCase() === nome.toLowerCase());
}

export function getLocationByNameAndType(nome: string, tipo?: string): Location | undefined {
  return getLocations().find(l => 
    l.nome.toLowerCase() === nome.toLowerCase() &&
    (tipo ? l.tipo === tipo : true)
  );
}

export function addLocation(location: Location): void {
  const locations = getLocations();
  locations.push(location);
  saveLocations(locations);
}

export function updateLocation(id: string, updates: Partial<Location>): void {
  const locations = getLocations();
  const index = locations.findIndex(l => l.id === id);
  if (index !== -1) {
    locations[index] = { ...locations[index], ...updates, dataAtualizacao: new Date().toISOString() };
    saveLocations(locations);
  }
}

export function deleteLocation(id: string): void {
  // Soft delete - apenas desativa
  updateLocation(id, { ativo: false });
}

// ============= TROCAS =============

export function getExchanges(): Exchange[] {
  return getFromStorage<Exchange[]>(STORAGE_KEYS.TROCAS, []);
}

export function saveExchanges(exchanges: Exchange[]): void {
  saveToStorage(STORAGE_KEYS.TROCAS, exchanges);
}

export function addExchange(exchange: Exchange): void {
  const exchanges = getExchanges();
  exchanges.push(exchange);
  saveExchanges(exchanges);
}

export function getExchangesByInstrument(instrumentId: string): Exchange[] {
  return getExchanges().filter(e => 
    e.instrumentoSaiId === instrumentId || e.instrumentoEntraId === instrumentId
  );
}

export function getExchangesByLocation(localId: string): Exchange[] {
  return getExchanges().filter(e => e.localId === localId);
}

// ============= TIPOS DE INSTRUMENTO =============

export function getInstrumentTypes(): InstrumentType[] {
  let types = getFromStorage<InstrumentType[]>(STORAGE_KEYS.TIPOS_INSTRUMENTO, []);

  // Migração: levar limite global do Critério da Mesa para os Tipos (Mesa de Inspeção)
  const rawConfig = getFromStorage<Partial<AppConfig>>(STORAGE_KEYS.CONFIG, {});
  if (!rawConfig.criterioMesaMigratedToTypes) {
    const globalLimite = rawConfig.limiteCriterioMesaMmPorM ?? 0.030;
    let mutated = false;
    types = types.map(t => {
      if (_isMesaInspecaoByName(t.nome) && (t.criterioMesaMmPorM == null)) {
        mutated = true;
        return { ...t, criterioMesaMmPorM: globalLimite };
      }
      return t;
    });
    if (mutated) {
      saveToStorage(STORAGE_KEYS.TIPOS_INSTRUMENTO, types);
    }
    saveToStorage(STORAGE_KEYS.CONFIG, { ...rawConfig, criterioMesaMigratedToTypes: true });
  }

  // Migration: ensure all types have aplicavelPara
  return types.map(t => ({
    ...t,
    aplicavelPara: t.aplicavelPara || 'todos',
  }));
}

export function saveInstrumentTypes(types: InstrumentType[]): void {
  saveToStorage(STORAGE_KEYS.TIPOS_INSTRUMENTO, types);
}

export function getInstrumentTypeById(id: string): InstrumentType | undefined {
  return getInstrumentTypes().find(t => t.id === id);
}

export function getInstrumentTypeByName(nome: string): InstrumentType | undefined {
  return getInstrumentTypes().find(t => t.nome.toLowerCase() === nome.toLowerCase());
}

export function addInstrumentType(type: InstrumentType): void {
  const types = getInstrumentTypes();
  types.push(type);
  saveInstrumentTypes(types);
}

export function updateInstrumentType(id: string, updates: Partial<InstrumentType>): void {
  const types = getInstrumentTypes();
  const index = types.findIndex(t => t.id === id);
  if (index !== -1) {
    types[index] = { ...types[index], ...updates, dataAtualizacao: new Date().toISOString() };
    saveInstrumentTypes(types);
  }
}

export function deleteInstrumentType(id: string): void {
  // Soft delete - apenas desativa
  updateInstrumentType(id, { ativo: false });
}

// ============= AUDITORIAS =============

export function getAuditSessions(): AuditSession[] {
  return getFromStorage<AuditSession[]>(STORAGE_KEYS.AUDITORIAS, []);
}

export function saveAuditSessions(sessions: AuditSession[]): void {
  saveToStorage(STORAGE_KEYS.AUDITORIAS, sessions);
}

export function getAuditSessionById(id: string): AuditSession | undefined {
  return getAuditSessions().find(s => s.id === id);
}

export function addAuditSession(session: AuditSession): void {
  const sessions = getAuditSessions();
  sessions.push(session);
  saveAuditSessions(sessions);
}

export function updateAuditSession(id: string, updates: Partial<AuditSession>): void {
  const sessions = getAuditSessions();
  const index = sessions.findIndex(s => s.id === id);
  if (index !== -1) {
    sessions[index] = { ...sessions[index], ...updates };
    saveAuditSessions(sessions);
  }
}

export function deleteAuditSession(id: string): void {
  const sessions = getAuditSessions().filter(s => s.id !== id);
  saveAuditSessions(sessions);
  const items = getAuditItems().filter(i => i.auditId !== id);
  saveAuditItems(items);
}

export function getAuditItems(): AuditItem[] {
  return getFromStorage<AuditItem[]>(STORAGE_KEYS.AUDITORIA_ITENS, []);
}

export function saveAuditItems(items: AuditItem[]): void {
  saveToStorage(STORAGE_KEYS.AUDITORIA_ITENS, items);
}

export function getAuditItemsBySession(auditId: string): AuditItem[] {
  return getAuditItems().filter(i => i.auditId === auditId);
}

export function updateAuditItem(id: string, updates: Partial<AuditItem>): void {
  const items = getAuditItems();
  const index = items.findIndex(i => i.id === id);
  if (index !== -1) {
    items[index] = { ...items[index], ...updates };
    saveAuditItems(items);
  }
}

export function addAuditItemsBatch(newItems: AuditItem[]): void {
  const items = getAuditItems();
  items.push(...newItems);
  saveAuditItems(items);
}

// ============= BACKUP =============

export function createBackup(): BackupData {
  const config = getConfig();
  return {
    versao_sistema: config.versaoSistema,
    data_backup: new Date().toISOString(),
    usuarios: getUsers(),
    instrumentos: getInstruments(),
    calibracoes: getCalibrations(),
    movimentacoes: getMovements(),
    manutencoes: getMaintenances(),
    logs: getLogs(),
    locais: getLocations(),
    trocas: getExchanges(),
    tiposInstrumento: getInstrumentTypes(),
    auditorias: getAuditSessions(),
    auditoriaItens: getAuditItems(),
    configuracoes: config,
  };
}

export function downloadBackup(): void {
  const backup = createBackup();
  const dataStr = JSON.stringify(backup, null, 2);
  const blob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  
  const now = new Date();
  const dateStr = now.toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filename = `backup-instrumentos-${dateStr}.json`;
  
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  
  updateConfig({ ultimoBackup: now.toISOString() });
}

/**
 * Verifica se uma string é um hash bcrypt válido
 * Duplicado aqui para evitar dependência circular com auth.ts
 */
function isValidBcryptHashFormat(hash: string): boolean {
  if (!hash || typeof hash !== 'string') return false;
  const bcryptRegex = /^\$2[aby]\$\d{2}\$.{53}$/;
  return bcryptRegex.test(hash);
}

export function validateBackup(data: unknown): { 
  valid: boolean; 
  message: string; 
  warnings?: string[];
  preview?: { 
    instrumentos: number; 
    usuarios: number; 
    calibracoes: number;
    locais: number;
    trocas: number;
  } 
} {
  try {
    const backup = data as BackupData;
    
    if (!backup.versao_sistema || !backup.data_backup) {
      return { valid: false, message: 'Arquivo de backup inválido: faltam campos obrigatórios (versao_sistema, data_backup)' };
    }
    
    if (!Array.isArray(backup.usuarios)) {
      return { valid: false, message: 'Arquivo de backup inválido: campo usuarios deve ser um array' };
    }
    
    if (!Array.isArray(backup.instrumentos)) {
      return { valid: false, message: 'Arquivo de backup inválido: campo instrumentos deve ser um array' };
    }
    
    const warnings: string[] = [];
    
    // Validar campos opcionais
    if (!Array.isArray(backup.locais)) {
      warnings.push('Campo locais não encontrado - será criado vazio');
    }
    
    if (!Array.isArray(backup.trocas)) {
      warnings.push('Campo trocas não encontrado - será criado vazio');
    }
    
    // Validar senhas dos usuários
    const usuariosInvalidos = backup.usuarios.filter(u => 
      !u.senhaHash || !isValidBcryptHashFormat(u.senhaHash)
    );
    
    if (usuariosInvalidos.length > 0) {
      warnings.push(
        `${usuariosInvalidos.length} usuário(s) com senha em formato inválido serão bloqueados até recriação`
      );
    }
    
    return {
      valid: true,
      message: 'Backup válido',
      warnings: warnings.length > 0 ? warnings : undefined,
      preview: {
        instrumentos: backup.instrumentos.length,
        usuarios: backup.usuarios.length,
        calibracoes: backup.calibracoes?.length || 0,
        locais: backup.locais?.length || 0,
        trocas: backup.trocas?.length || 0,
      },
    };
  } catch {
    return { valid: false, message: 'Erro ao ler arquivo de backup' };
  }
}

/**
 * Limpa completamente todos os dados do localStorage
 * Chamado antes de restaurar um backup para garantir estado limpo
 */
export function clearAllData(): void {
  localStorage.removeItem(STORAGE_KEYS.USUARIOS);
  localStorage.removeItem(STORAGE_KEYS.INSTRUMENTOS);
  localStorage.removeItem(STORAGE_KEYS.CALIBRACOES);
  localStorage.removeItem(STORAGE_KEYS.MOVIMENTACOES);
  localStorage.removeItem(STORAGE_KEYS.MANUTENCOES);
  localStorage.removeItem(STORAGE_KEYS.LOGS);
  localStorage.removeItem(STORAGE_KEYS.CONFIG);
  localStorage.removeItem(STORAGE_KEYS.LOCAIS);
  localStorage.removeItem(STORAGE_KEYS.TROCAS);
  localStorage.removeItem(STORAGE_KEYS.TIPOS_INSTRUMENTO);
  localStorage.removeItem(STORAGE_KEYS.AUDITORIAS);
  localStorage.removeItem(STORAGE_KEYS.AUDITORIA_ITENS);
  // NÃO remove SESSION para permitir restauração por usuário logado
}

/**
 * Reaplicar todas as trocas em ordem cronológica
 * para reconstruir o estado final dos instrumentos
 */
function reapplyExchangesToInstruments(): void {
  const exchanges = getExchanges();
  const instruments = getInstruments();

  if (exchanges.length === 0) return;

  // Ordenar trocas por dataHora (ordem cronológica)
  const sortedExchanges = [...exchanges].sort((a, b) => 
    new Date(a.dataHora).getTime() - new Date(b.dataHora).getTime()
  );

  // Criar mapa de instrumentos para acesso rápido
  const instrumentMap = new Map(instruments.map(i => [i.id, i]));

  // Processar cada troca em ordem
  for (const exchange of sortedExchanges) {
    // Instrumento que ENTRA no local -> status = em_uso, localAtualId = localId
    if (exchange.instrumentoEntraId) {
      const inst = instrumentMap.get(exchange.instrumentoEntraId);
      if (inst) {
        inst.status = 'em_uso';
        inst.localAtualId = exchange.localId;
      }
    }

    // Instrumento que SAI do local -> status = instrumentoSaiStatus, remover localAtualId
    if (exchange.instrumentoSaiId) {
      const inst = instrumentMap.get(exchange.instrumentoSaiId);
      if (inst) {
        inst.status = (exchange.instrumentoSaiStatus as 'disponivel' | 'em_uso' | 'calibracao' | 'manutencao' | 'inativo') || 'disponivel';
        inst.localAtualId = undefined;
      }
    }
  }

  // Salvar instrumentos com estado atualizado
  saveInstruments(Array.from(instrumentMap.values()));
}

export function restoreBackup(backup: BackupData, mode: 'replace' | 'merge'): void {
  if (mode === 'replace') {
    // ===== PASSO 1: RESET TOTAL =====
    // Limpar completamente o localStorage antes de restaurar
    clearAllData();

    // ===== PASSO 2: RESTAURAR NA ORDEM CORRETA =====
    // ORDEM OBRIGATÓRIA: Configurações → Usuários → Locais → Instrumentos → Trocas → Logs
    // Motivo: Instrumentos dependem de Locais (localAtualId), Trocas dependem de ambos

    // 2.1 - CONFIGURAÇÕES (primeiro para garantir versão do sistema)
    if (backup.configuracoes) {
      localStorage.setItem(STORAGE_KEYS.CONFIG, JSON.stringify(backup.configuracoes));
    }

    // 2.2 - USUÁRIOS
    if (backup.usuarios && Array.isArray(backup.usuarios)) {
      localStorage.setItem(STORAGE_KEYS.USUARIOS, JSON.stringify(backup.usuarios));
    }

    // 2.3 - LOCAIS (CRÍTICO: deve vir antes de instrumentos)
    if (backup.locais && Array.isArray(backup.locais)) {
      localStorage.setItem(STORAGE_KEYS.LOCAIS, JSON.stringify(backup.locais));
    }

    // 2.3.1 - TIPOS DE INSTRUMENTO (deve vir antes de instrumentos)
    if (backup.tiposInstrumento && Array.isArray(backup.tiposInstrumento)) {
      localStorage.setItem(STORAGE_KEYS.TIPOS_INSTRUMENTO, JSON.stringify(backup.tiposInstrumento));
    }

    // 2.4 - INSTRUMENTOS (com migração de localAtualId de campos legados)
    if (backup.instrumentos && Array.isArray(backup.instrumentos)) {
      // Carregar locais já restaurados para migração
      const locaisRestaurados: Location[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.LOCAIS) || '[]');
      const locaisCriados: Location[] = [];

      const normalizeName = (s: string) => s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

      const findLocationByText = (text: string): Location | undefined => {
        const normalized = normalizeName(text);
        return [...locaisRestaurados, ...locaisCriados].find(l => normalizeName(l.nome) === normalized);
      };

      const instrumentosNormalizados = backup.instrumentos.map(inst => {
        const instAny = inst as unknown as Record<string, unknown>;
        let localAtualId = inst.localAtualId;

        // Se localAtualId existe, verificar se o local realmente está presente
        if (localAtualId) {
          const exists = [...locaisRestaurados, ...locaisCriados].find(l => l.id === localAtualId);
          if (exists) return { ...inst, localAtualId };
          // localAtualId aponta para local inexistente - tentar migrar
        }

        // Tentar resolver por campos legados
        const legacyFields = [instAny.local, instAny.localNome, instAny.localAtual, instAny.localTag];
        for (const field of legacyFields) {
          if (field && typeof field === 'string' && field.trim()) {
            const found = findLocationByText(field as string);
            if (found) {
              return { ...inst, localAtualId: found.id };
            }
            // Criar local automaticamente
            const novoLocal: Location = {
              id: generateId(),
              nome: (field as string).trim(),
              tipo: 'maquina',
              ativo: true,
              dataCriacao: new Date().toISOString(),
              dataAtualizacao: new Date().toISOString(),
            };
            locaisCriados.push(novoLocal);
            return { ...inst, localAtualId: novoLocal.id };
          }
        }

        return { ...inst, localAtualId };
      });

      // Salvar locais atualizados (originais + criados automaticamente)
      if (locaisCriados.length > 0) {
        const todosLocais = [...locaisRestaurados, ...locaisCriados];
        localStorage.setItem(STORAGE_KEYS.LOCAIS, JSON.stringify(todosLocais));
      }

      localStorage.setItem(STORAGE_KEYS.INSTRUMENTOS, JSON.stringify(instrumentosNormalizados));
    }

    // 2.5 - TROCAS (CRÍTICO: histórico de movimentações)
    if (backup.trocas && Array.isArray(backup.trocas)) {
      localStorage.setItem(STORAGE_KEYS.TROCAS, JSON.stringify(backup.trocas));
    }

    // 2.6 - LOGS
    if (backup.logs && Array.isArray(backup.logs)) {
      localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(backup.logs));
    }

    // 2.7 - CALIBRAÇÕES
    if (backup.calibracoes && Array.isArray(backup.calibracoes)) {
      localStorage.setItem(STORAGE_KEYS.CALIBRACOES, JSON.stringify(backup.calibracoes));
    }

    // 2.8 - MOVIMENTAÇÕES
    if (backup.movimentacoes && Array.isArray(backup.movimentacoes)) {
      localStorage.setItem(STORAGE_KEYS.MOVIMENTACOES, JSON.stringify(backup.movimentacoes));
    }

    // 2.9 - MANUTENÇÕES
    if (backup.manutencoes && Array.isArray(backup.manutencoes)) {
      localStorage.setItem(STORAGE_KEYS.MANUTENCOES, JSON.stringify(backup.manutencoes));
    }

    // 2.10 - AUDITORIAS
    if (backup.auditorias && Array.isArray(backup.auditorias)) {
      localStorage.setItem(STORAGE_KEYS.AUDITORIAS, JSON.stringify(backup.auditorias));
    }
    if (backup.auditoriaItens && Array.isArray(backup.auditoriaItens)) {
      localStorage.setItem(STORAGE_KEYS.AUDITORIA_ITENS, JSON.stringify(backup.auditoriaItens));
    }

    // ===== PASSO 3: REAPLICAR TROCAS (PASSO CRÍTICO) =====
    // Reconstruir estado final dos instrumentos baseado no histórico de trocas
    reapplyExchangesToInstruments();

  } else {
    // Merge mode: add new items, update existing by ID
    const existingUsers = getUsers();
    backup.usuarios.forEach(u => {
      const existing = existingUsers.find(e => e.id === u.id);
      if (!existing) existingUsers.push(u);
    });
    saveUsers(existingUsers);
    
    const existingLocations = getLocations();
    backup.locais?.forEach(l => {
      if (!existingLocations.find(e => e.id === l.id)) existingLocations.push(l);
    });
    saveLocations(existingLocations);
    
    const existingInstruments = getInstruments();
    backup.instrumentos.forEach(i => {
      const index = existingInstruments.findIndex(e => e.id === i.id);
      if (index === -1) existingInstruments.push(i);
      else existingInstruments[index] = i;
    });
    saveInstruments(existingInstruments);
    
    const existingExchanges = getExchanges();
    backup.trocas?.forEach(t => {
      if (!existingExchanges.find(e => e.id === t.id)) existingExchanges.push(t);
    });
    saveExchanges(existingExchanges);
    
    const existingCalibrations = getCalibrations();
    backup.calibracoes?.forEach(c => {
      if (!existingCalibrations.find(e => e.id === c.id)) existingCalibrations.push(c);
    });
    saveCalibrations(existingCalibrations);
    
    const existingMovements = getMovements();
    backup.movimentacoes?.forEach(m => {
      if (!existingMovements.find(e => e.id === m.id)) existingMovements.push(m);
    });
    saveMovements(existingMovements);
    
    const existingMaintenances = getMaintenances();
    backup.manutencoes?.forEach(m => {
      if (!existingMaintenances.find(e => e.id === m.id)) existingMaintenances.push(m);
    });
    saveMaintenances(existingMaintenances);
    
    // Tipos de Instrumento
    const existingTypes = getInstrumentTypes();
    backup.tiposInstrumento?.forEach(t => {
      if (!existingTypes.find(e => e.id === t.id)) existingTypes.push(t);
    });
    saveInstrumentTypes(existingTypes);

    // Auditorias
    const existingSessions = getAuditSessions();
    backup.auditorias?.forEach(s => {
      if (!existingSessions.find(e => e.id === s.id)) existingSessions.push(s);
    });
    saveAuditSessions(existingSessions);

    const existingAuditItems = getAuditItems();
    backup.auditoriaItens?.forEach(i => {
      if (!existingAuditItems.find(e => e.id === i.id)) existingAuditItems.push(i);
    });
    saveAuditItems(existingAuditItems);
    
    // Reaplicar trocas para reconstruir estado
    reapplyExchangesToInstruments();
  }
}

// ============= ESTATÍSTICAS =============

export function getInstrumentStats() {
  const instruments = getInstruments();
  const now = new Date();
  
  let total = instruments.length;
  let disponiveis = 0;
  let emUso = 0;
  let emManutencao = 0;
  let emCalibracao = 0;
  let inativos = 0;
  let calibracoesVencidas = 0;
  let calibracoesProximas = 0;
  
  instruments.forEach(inst => {
    switch (inst.status) {
      case 'disponivel': disponiveis++; break;
      case 'em_uso': emUso++; break;
      case 'manutencao': emManutencao++; break;
      case 'calibracao': emCalibracao++; break;
      case 'inativo': inativos++; break;
    }
    
    if (inst.requerCalibracao) {
      const lastCal = getLastCalibration(inst.id);
      if (lastCal) {
        const proxCal = new Date(lastCal.proximaCalibracao);
        if (proxCal < now) {
          calibracoesVencidas++;
        } else {
          const diff = (proxCal.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
          if (diff <= 30) {
            calibracoesProximas++;
          }
        }
      } else {
        calibracoesVencidas++;
      }
    }
  });
  
  return {
    total,
    disponiveis,
    emUso,
    emManutencao,
    emCalibracao,
    inativos,
    calibracoesVencidas,
    calibracoesProximas,
  };
}

export interface CategoryStats {
  total: number;
  disponiveis: number;
  emUso: number;
  emCalibracao: number;
  emManutencao: number;
}

export function getStatsByCategory(): Record<string, CategoryStats> {
  const instruments = getInstruments();
  const categories = ['instrumento', 'balanca', 'amperimetro'];
  const result: Record<string, CategoryStats> = {};

  categories.forEach(cat => {
    result[cat] = { total: 0, disponiveis: 0, emUso: 0, emCalibracao: 0, emManutencao: 0 };
  });

  instruments.forEach(inst => {
    if (inst.status === 'inativo' || inst.status === 'descartado') return;
    if (inst.deletado || inst.oculto) return;
    const cat = inst.categoriaItem || 'instrumento';
    if (!result[cat]) {
      result[cat] = { total: 0, disponiveis: 0, emUso: 0, emCalibracao: 0, emManutencao: 0 };
    }
    result[cat].total++;
    switch (inst.status) {
      case 'disponivel': result[cat].disponiveis++; break;
      case 'em_uso': result[cat].emUso++; break;
      case 'calibracao': result[cat].emCalibracao++; break;
      case 'manutencao': result[cat].emManutencao++; break;
    }
  });

  return result;
}

export function getDaysSinceLastBackup(): number | null {
  const config = getConfig();
  if (!config.ultimoBackup) return null;
  const lastBackup = new Date(config.ultimoBackup);
  const now = new Date();
  return Math.floor((now.getTime() - lastBackup.getTime()) / (1000 * 60 * 60 * 24));
}
