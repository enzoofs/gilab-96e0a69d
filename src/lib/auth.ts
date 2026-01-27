// ============= SISTEMA DE AUTENTICAÇÃO =============

import bcrypt from 'bcryptjs';
import type { User, UserRole } from '@/types';
import {
  generateId,
  getUsers,
  getUserByUsername,
  addUser as addUserToStorage,
  updateUser,
  saveSession,
  clearSession,
  getSession,
  isSessionValid,
  getUserById,
  getConfig,
  addLog,
} from './storage';

const SALT_ROUNDS = 10;

// ============= BLOQUEIO POR TENTATIVAS INVÁLIDAS =============

const MAX_TENTATIVAS = 3;
const TEMPO_BLOQUEIO_MS = 5 * 60 * 1000; // 5 minutos
const STORAGE_KEY_TENTATIVAS = 'app_login_tentativas';

interface LoginAttempt {
  tentativas: number;
  bloqueadoAte: string | null; // ISO timestamp
}

function getLoginAttempts(username: string): LoginAttempt {
  try {
    const data = localStorage.getItem(STORAGE_KEY_TENTATIVAS);
    if (!data) return { tentativas: 0, bloqueadoAte: null };
    const attempts = JSON.parse(data);
    return attempts[username] || { tentativas: 0, bloqueadoAte: null };
  } catch {
    return { tentativas: 0, bloqueadoAte: null };
  }
}

function setLoginAttempts(username: string, data: LoginAttempt): void {
  try {
    const allAttempts = JSON.parse(localStorage.getItem(STORAGE_KEY_TENTATIVAS) || '{}');
    allAttempts[username] = data;
    localStorage.setItem(STORAGE_KEY_TENTATIVAS, JSON.stringify(allAttempts));
  } catch {
    console.error('Erro ao salvar tentativas de login');
  }
}

function clearLoginAttempts(username: string): void {
  try {
    const allAttempts = JSON.parse(localStorage.getItem(STORAGE_KEY_TENTATIVAS) || '{}');
    delete allAttempts[username];
    localStorage.setItem(STORAGE_KEY_TENTATIVAS, JSON.stringify(allAttempts));
  } catch {
    console.error('Erro ao limpar tentativas de login');
  }
}

function isUserBlocked(username: string): { blocked: boolean; remainingMinutes: number } {
  const attempts = getLoginAttempts(username);
  
  if (!attempts.bloqueadoAte) {
    return { blocked: false, remainingMinutes: 0 };
  }
  
  const bloqueadoAte = new Date(attempts.bloqueadoAte);
  const agora = new Date();
  
  if (agora >= bloqueadoAte) {
    // Bloqueio expirou, limpar dados
    clearLoginAttempts(username);
    return { blocked: false, remainingMinutes: 0 };
  }
  
  const remainingMs = bloqueadoAte.getTime() - agora.getTime();
  const remainingMinutes = Math.ceil(remainingMs / 60000);
  
  return { blocked: true, remainingMinutes };
}

// ============= VALIDAÇÃO DE HASH BCRYPT =============

/**
 * Verifica se uma string é um hash bcrypt válido
 * Hashes bcrypt começam com $2a$, $2b$ ou $2y$ e têm 60 caracteres
 */
export function isValidBcryptHash(hash: string): boolean {
  if (!hash || typeof hash !== 'string') return false;
  const bcryptRegex = /^\$2[aby]\$\d{2}\$.{53}$/;
  return bcryptRegex.test(hash);
}

// ============= FUNÇÕES DE HASH =============

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, SALT_ROUNDS);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  // Validação adicional: só tenta comparar se o hash for válido
  if (!isValidBcryptHash(hash)) {
    return false;
  }
  return bcrypt.compare(password, hash);
}

// ============= VALIDAÇÃO DE SENHA =============

export function validatePasswordStrength(password: string): { valid: boolean; message: string } {
  if (password.length < 8) {
    return { valid: false, message: 'A senha deve ter no mínimo 8 caracteres' };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, message: 'A senha deve conter pelo menos uma letra minúscula' };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, message: 'A senha deve conter pelo menos uma letra maiúscula' };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, message: 'A senha deve conter pelo menos um número' };
  }
  return { valid: true, message: 'Senha válida' };
}

// ============= AUTENTICAÇÃO =============

export async function login(
  username: string,
  password: string
): Promise<{ success: boolean; user?: User; message: string }> {
  // PASSO 1: Verificar bloqueio ANTES de qualquer validação
  const blockStatus = isUserBlocked(username);
  if (blockStatus.blocked) {
    addLog('login_bloqueado', `Tentativa de login durante bloqueio: ${username}`, 'Sistema', 'system');
    return { 
      success: false, 
      message: `Conta temporariamente bloqueada. Tente novamente em ${blockStatus.remainingMinutes} minuto(s).` 
    };
  }

  const user = getUserByUsername(username);
  
  if (!user) {
    // Incrementar tentativas mesmo para usuário inexistente (proteção contra enumeração)
    const attempts = getLoginAttempts(username);
    const novasTentativas = attempts.tentativas + 1;
    
    if (novasTentativas >= MAX_TENTATIVAS) {
      const bloqueadoAte = new Date(Date.now() + TEMPO_BLOQUEIO_MS).toISOString();
      setLoginAttempts(username, { tentativas: novasTentativas, bloqueadoAte });
      addLog('usuario_bloqueado', `Usuário ${username} bloqueado por ${MAX_TENTATIVAS} tentativas inválidas`, 'Sistema', 'system');
      return { 
        success: false, 
        message: 'Conta temporariamente bloqueada por tentativas inválidas. Tente novamente em 5 minutos.' 
      };
    } else {
      setLoginAttempts(username, { tentativas: novasTentativas, bloqueadoAte: null });
    }
    
    addLog('login_falha', `Tentativa de login com usuário inexistente: ${username}`, 'Sistema', 'system');
    return { success: false, message: 'Usuário ou senha incorretos' };
  }
  
  if (!user.ativo) {
    addLog('login_falha', `Tentativa de login com usuário desativado: ${username}`, 'Sistema', 'system');
    return { success: false, message: 'Usuário desativado. Contate o administrador.' };
  }
  
  // VALIDAÇÃO: Detectar usuário com senha em formato inválido (legado)
  if (!isValidBcryptHash(user.senhaHash)) {
    addLog('login_falha', `Usuário ${username} possui senha em formato inválido (legado)`, 'Sistema', 'system');
    return { 
      success: false, 
      message: 'Conta com formato de senha desatualizado. Solicite ao administrador para recriar seu usuário.' 
    };
  }
  
  const isValid = await verifyPassword(password, user.senhaHash);
  
  if (!isValid) {
    // Incrementar tentativas para senha incorreta
    const attempts = getLoginAttempts(username);
    const novasTentativas = attempts.tentativas + 1;
    
    if (novasTentativas >= MAX_TENTATIVAS) {
      const bloqueadoAte = new Date(Date.now() + TEMPO_BLOQUEIO_MS).toISOString();
      setLoginAttempts(username, { tentativas: novasTentativas, bloqueadoAte });
      addLog('usuario_bloqueado', `Usuário ${username} bloqueado por ${MAX_TENTATIVAS} tentativas inválidas`, 'Sistema', 'system');
      return { 
        success: false, 
        message: 'Conta temporariamente bloqueada por tentativas inválidas. Tente novamente em 5 minutos.' 
      };
    } else {
      setLoginAttempts(username, { tentativas: novasTentativas, bloqueadoAte: null });
      addLog('login_falha', `Senha incorreta para ${username} (tentativa ${novasTentativas}/${MAX_TENTATIVAS})`, 'Sistema', 'system');
    }
    
    return { success: false, message: 'Usuário ou senha incorretos' };
  }
  
  // Login bem-sucedido: limpar tentativas
  clearLoginAttempts(username);
  
  // Atualiza último acesso
  updateUser(user.id, { ultimoAcesso: new Date().toISOString() });
  
  // Salva sessão
  const config = getConfig();
  saveSession(user.id, config.timeoutMinutos);
  
  addLog('login_sucesso', `Usuário fez login`, user.nome, user.id);
  
  return { success: true, user, message: 'Login realizado com sucesso' };
}

export function logout(userId: string, userName: string): void {
  addLog('logout', 'Usuário fez logout', userName, userId);
  clearSession();
}

export function getCurrentUser(): User | null {
  if (!isSessionValid()) {
    return null;
  }
  
  const session = getSession();
  if (!session) return null;
  
  return getUserById(session.userId) || null;
}

export function checkSession(): { valid: boolean; user: User | null; expiresAt: string | null } {
  const session = getSession();
  
  if (!session) {
    return { valid: false, user: null, expiresAt: null };
  }
  
  if (new Date(session.expiry) <= new Date()) {
    const user = getUserById(session.userId);
    if (user) {
      addLog('sessao_expirada', 'Sessão expirou por inatividade', user.nome, user.id);
    }
    clearSession();
    return { valid: false, user: null, expiresAt: null };
  }
  
  const user = getUserById(session.userId);
  return { valid: true, user: user || null, expiresAt: session.expiry };
}

// ============= GESTÃO DE USUÁRIOS =============

export async function createUser(
  nome: string,
  usuario: string,
  senha: string,
  perfil: UserRole,
  email?: string,
  createdBy?: { id: string; nome: string }
): Promise<{ success: boolean; user?: User; message: string }> {
  // Verifica se usuário já existe
  if (getUserByUsername(usuario)) {
    return { success: false, message: 'Nome de usuário já existe' };
  }
  
  // Valida senha
  const passwordValidation = validatePasswordStrength(senha);
  if (!passwordValidation.valid) {
    return { success: false, message: passwordValidation.message };
  }
  
  const senhaHash = await hashPassword(senha);
  
  // VALIDAÇÃO: Garantir que hash foi gerado corretamente
  if (!isValidBcryptHash(senhaHash)) {
    console.error('Erro crítico: Hash de senha não foi gerado corretamente');
    return { success: false, message: 'Erro interno ao processar senha. Tente novamente.' };
  }
  
  const newUser: User = {
    id: generateId(),
    nome,
    usuario,
    email,
    senhaHash,
    perfil,
    ativo: true,
    forcarTrocaSenha: false,
    dataCriacao: new Date().toISOString(),
  };
  
  addUserToStorage(newUser);
  
  if (createdBy) {
    addLog(
      'usuario_criado',
      `Criou usuário ${usuario} com perfil ${perfil}`,
      createdBy.nome,
      createdBy.id
    );
  }
  
  return { success: true, user: newUser, message: 'Usuário criado com sucesso' };
}

export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string
): Promise<{ success: boolean; message: string }> {
  const user = getUserById(userId);
  if (!user) {
    return { success: false, message: 'Usuário não encontrado' };
  }
  
  const isValid = await verifyPassword(currentPassword, user.senhaHash);
  if (!isValid) {
    return { success: false, message: 'Senha atual incorreta' };
  }
  
  const passwordValidation = validatePasswordStrength(newPassword);
  if (!passwordValidation.valid) {
    return { success: false, message: passwordValidation.message };
  }
  
  const newHash = await hashPassword(newPassword);
  
  // VALIDAÇÃO: Garantir que novo hash foi gerado corretamente
  if (!isValidBcryptHash(newHash)) {
    console.error('Erro crítico: Hash de senha não foi gerado corretamente');
    return { success: false, message: 'Erro interno ao processar senha. Tente novamente.' };
  }
  
  updateUser(userId, { senhaHash: newHash, forcarTrocaSenha: false });
  
  addLog('senha_alterada', 'Alterou sua própria senha', user.nome, user.id);
  
  return { success: true, message: 'Senha alterada com sucesso' };
}

export async function resetPassword(
  adminId: string,
  adminName: string,
  targetUserId: string
): Promise<{ success: boolean; tempPassword?: string; message: string }> {
  const targetUser = getUserById(targetUserId);
  if (!targetUser) {
    return { success: false, message: 'Usuário não encontrado' };
  }
  
  // Gera senha temporária
  const tempPassword = `Temp${new Date().getFullYear()}@${Math.random().toString(36).slice(-4).toUpperCase()}`;
  const newHash = await hashPassword(tempPassword);
  
  // VALIDAÇÃO: Garantir que hash foi gerado corretamente
  if (!isValidBcryptHash(newHash)) {
    console.error('Erro crítico: Hash de senha não foi gerado corretamente');
    return { success: false, message: 'Erro interno ao processar senha. Tente novamente.' };
  }
  
  updateUser(targetUserId, { senhaHash: newHash, forcarTrocaSenha: true });
  
  addLog(
    'senha_resetada',
    `Resetou senha de ${targetUser.usuario}`,
    adminName,
    adminId
  );
  
  return { success: true, tempPassword, message: 'Senha resetada com sucesso' };
}

// ============= PERMISSÕES =============

export function canAccess(user: User | null, requiredRole: UserRole[]): boolean {
  if (!user) return false;
  return requiredRole.includes(user.perfil);
}

export function isAdmin(user: User | null): boolean {
  return user?.perfil === 'admin';
}

export function canEdit(user: User | null): boolean {
  return user?.perfil === 'admin' || user?.perfil === 'operador';
}

export function canDelete(user: User | null): boolean {
  return user?.perfil === 'admin';
}

// Novas funções de permissão específicas
export function canPerformExchange(user: User | null): boolean {
  return user?.perfil === 'admin' || user?.perfil === 'operador';
}

export function canManageInstruments(user: User | null): boolean {
  return user?.perfil === 'admin' || user?.perfil === 'operador';
}

export function canManageUsers(user: User | null): boolean {
  return user?.perfil === 'admin';
}

export function canPromoteUser(user: User | null): boolean {
  return user?.perfil === 'admin';
}

export function hasNoUsers(): boolean {
  return getUsers().length === 0;
}

/**
 * Altera o perfil de um usuário (apenas admin pode fazer)
 */
export function changeUserRole(
  adminId: string,
  adminName: string,
  targetUserId: string,
  newRole: UserRole
): { success: boolean; message: string } {
  const targetUser = getUserById(targetUserId);
  
  if (!targetUser) {
    return { success: false, message: 'Usuário não encontrado' };
  }
  
  if (targetUserId === adminId) {
    return { success: false, message: 'Você não pode alterar seu próprio perfil' };
  }
  
  const oldRole = targetUser.perfil;
  updateUser(targetUserId, { perfil: newRole });
  
  addLog(
    'perfil_alterado',
    `Alterou perfil de ${targetUser.usuario} de ${oldRole} para ${newRole}`,
    adminName,
    adminId
  );
  
  return { success: true, message: `Perfil alterado para ${newRole} com sucesso` };
}

// ============= INTEGRIDADE DE USUÁRIOS =============

/**
 * Verifica a integridade dos hashes de senha de todos os usuários
 * Útil para administradores identificarem contas legadas
 */
export function checkUsersIntegrity(): { 
  total: number; 
  validos: number; 
  invalidos: { id: string; usuario: string }[] 
} {
  const users = getUsers();
  const invalidos = users.filter(u => !isValidBcryptHash(u.senhaHash));
  
  return {
    total: users.length,
    validos: users.length - invalidos.length,
    invalidos: invalidos.map(u => ({ id: u.id, usuario: u.usuario })),
  };
}

// ============= FUNÇÕES ADMINISTRATIVAS =============

/**
 * Interface com informações de bloqueio do usuário
 */
export interface UserBlockStatus {
  blocked: boolean;
  tentativas: number;
  bloqueadoAte: Date | null;
  remainingMinutes: number;
}

/**
 * Retorna informações detalhadas de bloqueio de um usuário
 */
export function getBlockedStatus(username: string): UserBlockStatus {
  const attempts = getLoginAttempts(username);
  
  if (!attempts.bloqueadoAte) {
    return { 
      blocked: false, 
      tentativas: attempts.tentativas, 
      bloqueadoAte: null, 
      remainingMinutes: 0 
    };
  }
  
  const bloqueadoAte = new Date(attempts.bloqueadoAte);
  const agora = new Date();
  
  if (agora >= bloqueadoAte) {
    clearLoginAttempts(username);
    return { blocked: false, tentativas: 0, bloqueadoAte: null, remainingMinutes: 0 };
  }
  
  const remainingMs = bloqueadoAte.getTime() - agora.getTime();
  const remainingMinutes = Math.ceil(remainingMs / 60000);
  
  return { 
    blocked: true, 
    tentativas: attempts.tentativas, 
    bloqueadoAte, 
    remainingMinutes 
  };
}

/**
 * Interface para usuário com status de bloqueio
 */
export interface UserWithStatus extends User {
  blockStatus: UserBlockStatus;
}

/**
 * Retorna todos os usuários com informações de status de bloqueio
 */
export function getAllUsersWithStatus(): UserWithStatus[] {
  const users = getUsers();
  return users.map(user => ({
    ...user,
    blockStatus: getBlockedStatus(user.usuario),
  }));
}

/**
 * Desbloqueia um usuário (limpa tentativas de login)
 */
export function unlockUser(
  adminId: string,
  adminName: string,
  targetUsername: string
): { success: boolean; message: string } {
  const user = getUserByUsername(targetUsername);
  
  if (!user) {
    return { success: false, message: 'Usuário não encontrado' };
  }
  
  clearLoginAttempts(targetUsername);
  
  addLog(
    'usuario_desbloqueado',
    `Desbloqueou usuário ${targetUsername}`,
    adminName,
    adminId
  );
  
  return { success: true, message: 'Usuário desbloqueado com sucesso' };
}

/**
 * Desativa um usuário (soft delete)
 */
export function deactivateUser(
  adminId: string,
  adminName: string,
  targetUserId: string
): { success: boolean; message: string } {
  const targetUser = getUserById(targetUserId);
  
  if (!targetUser) {
    return { success: false, message: 'Usuário não encontrado' };
  }
  
  if (targetUserId === adminId) {
    return { success: false, message: 'Você não pode desativar sua própria conta' };
  }
  
  updateUser(targetUserId, { ativo: false });
  
  addLog(
    'usuario_desativado',
    `Desativou usuário ${targetUser.usuario}`,
    adminName,
    adminId
  );
  
  return { success: true, message: 'Usuário desativado com sucesso' };
}

/**
 * Reativa um usuário
 */
export function activateUser(
  adminId: string,
  adminName: string,
  targetUserId: string
): { success: boolean; message: string } {
  const targetUser = getUserById(targetUserId);
  
  if (!targetUser) {
    return { success: false, message: 'Usuário não encontrado' };
  }
  
  updateUser(targetUserId, { ativo: true });
  
  addLog(
    'usuario_reativado',
    `Reativou usuário ${targetUser.usuario}`,
    adminName,
    adminId
  );
  
  return { success: true, message: 'Usuário reativado com sucesso' };
}
