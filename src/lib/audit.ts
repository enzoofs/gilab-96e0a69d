// ============= LÓGICA DE AUDITORIA INTERNA =============

import {
  generateId,
  getInstruments,
  getLocations,
  getInstrumentById,
  getInstrumentByTag,
  updateInstrument,
  addExchange,
  getLocationById,
  addAuditSession,
  addAuditItemsBatch,
  updateAuditItem,
  updateAuditSession,
  getAuditItemsBySession,
  getAuditItems,
  addLogEvent,
  getInstrumentTypeById,
} from './storage';
import { getCalibrationStatus } from './calibration';
import { markBackupOutdated } from './backupStatus';
import type {
  AuditSession,
  AuditItem,
  AuditItemResult,
  AuditCorrectiveAction,
  Exchange,
  ExitDestination,
  InstrumentStatus,
} from '@/types';

// ============= CRIAR RODADA =============

export interface CreateAuditParams {
  titulo: string;
  localIds: string[];
  somenteMaquinas: boolean;
  incluirInstrumentos: boolean;
  incluirBalancas: boolean;
  incluirAmperimetros: boolean;
  userId: string;
  userName: string;
}

export function createAuditSession(params: CreateAuditParams): { session: AuditSession; itemCount: number } {
  const now = new Date().toISOString();
  const session: AuditSession = {
    id: generateId(),
    titulo: params.titulo,
    dataHoraCriacao: now,
    criadoPorId: params.userId,
    criadoPorNome: params.userName,
    filtroLocalIds: params.localIds,
    filtroSomenteMaquinas: params.somenteMaquinas,
    incluirInstrumentos: params.incluirInstrumentos,
    incluirBalancas: params.incluirBalancas,
    incluirAmperimetros: params.incluirAmperimetros,
    status: 'em_andamento',
  };

  // Get snapshot of instruments in selected locations
  const instruments = getInstruments().filter(i => !i.deletado && !i.oculto);
  const locations = getLocations().filter(l => l.ativo);

  // Filter locations
  let targetLocations = locations;
  if (params.localIds.length > 0) {
    targetLocations = locations.filter(l => params.localIds.includes(l.id));
  }
  if (params.somenteMaquinas) {
    targetLocations = targetLocations.filter(l => l.tipo === 'maquina');
  }

  const targetLocationIds = new Set(targetLocations.map(l => l.id));

  // Build allowed categories
  const allowedCategories = new Set<string>();
  if (params.incluirInstrumentos) allowedCategories.add('instrumento');
  if (params.incluirBalancas) allowedCategories.add('balanca');
  if (params.incluirAmperimetros) allowedCategories.add('amperimetro');

  // Get instruments allocated to target locations with status em_uso, filtered by category
  const auditInstruments = instruments.filter(i => {
    const cat = i.categoriaItem || 'instrumento';
    return i.localAtualId &&
      targetLocationIds.has(i.localAtualId) &&
      i.status === 'em_uso' &&
      allowedCategories.has(cat);
  });

  const items: AuditItem[] = auditInstruments.map(inst => {
    const loc = getLocationById(inst.localAtualId!);
    const tipo = inst.tipoInstrumentoId ? getInstrumentTypeById(inst.tipoInstrumentoId) : undefined;
    const calStatus = getCalibrationStatus(inst.id);

    return {
      id: generateId(),
      auditId: session.id,
      localId: inst.localAtualId!,
      localNome: loc?.nome || 'Desconhecido',
      instrumentoId: inst.id,
      instrumentoCodigo: inst.tag,
      instrumentoNome: inst.nome,
      tipoNome: tipo?.nome || '',
      categoriaItem: inst.categoriaItem || 'instrumento',
      faixa: inst.faixa || (inst.faixaMin != null && inst.faixaMax != null ? `${inst.faixaMin}-${inst.faixaMax}` : ''),
      unidade: inst.unidadeMedicao || '',
      statusCalibracaoSnapshot: calStatus,
      resultado: 'pendente',
      acaoCorretiva: 'nenhuma',
    };
  });

  addAuditSession(session);
  addAuditItemsBatch(items);
  markBackupOutdated();

  addLogEvent({
    action: 'auditoria_criada',
    module: 'sistema',
    details: `Auditoria "${params.titulo}" criada com ${items.length} itens em ${targetLocations.length} locais`,
    severity: 'info',
    userName: params.userName,
    userId: params.userId,
  });

  return { session, itemCount: items.length };
}

// ============= REGISTRAR RESULTADO =============

export interface RegisterAuditResultParams {
  itemId: string;
  resultado: AuditItemResult;
  observacao?: string;
  operadorDigitado?: string;
  acaoCorretiva?: AuditCorrectiveAction;
  substitutoCodigo?: string;
  destinoInstrumentoSai?: ExitDestination;
  userId: string;
  userName: string;
}

export function registerAuditResult(params: RegisterAuditResultParams): { success: boolean; message: string } {
  const now = new Date().toISOString();

  // Validate required fields for non-OK results
  if (params.resultado !== 'ok' && params.resultado !== 'pendente') {
    if (!params.observacao?.trim()) {
      return { success: false, message: 'Motivo/observação é obrigatório para divergências.' };
    }
    if (!params.operadorDigitado?.trim()) {
      return { success: false, message: 'Nome do operador é obrigatório para divergências.' };
    }
  }

  const updates: Partial<AuditItem> = {
    resultado: params.resultado,
    observacaoAuditoria: params.observacao,
    operadorDigitado: params.operadorDigitado,
    acaoCorretiva: params.acaoCorretiva || 'nenhuma',
    usuarioSistemaId: params.userId,
    usuarioSistemaNome: params.userName,
    dataHoraConclusao: now,
  };

  // Handle corrective actions
  if (params.acaoCorretiva === 'substituido' && params.substitutoCodigo?.trim()) {
    const substituto = getInstrumentByTag(params.substitutoCodigo.trim());
    if (!substituto) {
      return { success: false, message: `Instrumento substituto "${params.substitutoCodigo}" não encontrado.` };
    }
    if (substituto.status !== 'disponivel') {
      return { success: false, message: `Instrumento "${params.substitutoCodigo}" não está disponível.` };
    }
    if (substituto.deletado || substituto.oculto) {
      return { success: false, message: `Instrumento "${params.substitutoCodigo}" não é elegível.` };
    }

    // Get the original item to know the location and instrument
    const allItems = getAuditItemsBySession('');
    // We need to read the specific item
    const items = getAuditItemsBySession('__placeholder__');
    // Actually get the item from all items
    const allAuditItems = (() => {
      const raw = localStorage.getItem('app_auditoria_itens');
      return raw ? JSON.parse(raw) as AuditItem[] : [];
    })();
    const currentItem = allAuditItems.find(i => i.id === params.itemId);
    if (!currentItem) {
      return { success: false, message: 'Item de auditoria não encontrado.' };
    }

    const originalInst = getInstrumentById(currentItem.instrumentoId);
    const destino = params.destinoInstrumentoSai || 'disponivel';

    // Execute the exchange: remove old, place new
    if (originalInst) {
      updateInstrument(originalInst.id, {
        status: destino as InstrumentStatus,
        localAtualId: undefined,
      });
    }
    updateInstrument(substituto.id, {
      status: 'em_uso',
      localAtualId: currentItem.localId,
    });

    // Create exchange record
    const exchange: Exchange = {
      id: generateId(),
      tipo: 'troca_instrumento',
      instrumentoSaiId: currentItem.instrumentoId,
      instrumentoSaiCodigo: currentItem.instrumentoCodigo,
      instrumentoSaiStatus: destino,
      instrumentoEntraId: substituto.id,
      instrumentoEntraCodigo: substituto.tag,
      localId: currentItem.localId,
      localNome: currentItem.localNome,
      motivo: `Auditoria interna: ${params.observacao || 'Substituição'}`,
      operador: params.operadorDigitado || '',
      usuarioSistema: params.userName,
      usuarioSistemaId: params.userId,
      dataHora: now,
      dataCriacao: now,
    };
    addExchange(exchange);

    updates.substitutoInstrumentoId = substituto.id;
    updates.substitutoCodigo = substituto.tag;
    updates.destinoInstrumentoSai = destino;

    addLogEvent({
      action: 'auditoria_item_divergente',
      module: 'sistema',
      details: `Auditoria: Substituição em ${currentItem.localNome} - Saiu ${currentItem.instrumentoCodigo} → ${destino}, Entrou ${substituto.tag} | Operador: ${params.operadorDigitado}`,
      entityType: 'instrumento',
      entityId: currentItem.instrumentoId,
      entityCode: currentItem.instrumentoCodigo,
      severity: 'warning',
      userName: params.userName,
      userId: params.userId,
    });

  } else if (params.acaoCorretiva === 'retirado_sem_reposicao') {
    const allAuditItems = (() => {
      const raw = localStorage.getItem('app_auditoria_itens');
      return raw ? JSON.parse(raw) as AuditItem[] : [];
    })();
    const currentItem = allAuditItems.find(i => i.id === params.itemId);
    if (!currentItem) {
      return { success: false, message: 'Item de auditoria não encontrado.' };
    }

    const destino = params.destinoInstrumentoSai || 'disponivel';
    const originalInst = getInstrumentById(currentItem.instrumentoId);
    if (originalInst) {
      updateInstrument(originalInst.id, {
        status: destino as InstrumentStatus,
        localAtualId: undefined,
      });
    }

    // Create exchange record (only exit)
    const exchange: Exchange = {
      id: generateId(),
      tipo: 'troca_instrumento',
      instrumentoSaiId: currentItem.instrumentoId,
      instrumentoSaiCodigo: currentItem.instrumentoCodigo,
      instrumentoSaiStatus: destino,
      localId: currentItem.localId,
      localNome: currentItem.localNome,
      motivo: `Auditoria interna: ${params.observacao || 'Retirada sem reposição'}`,
      operador: params.operadorDigitado || '',
      usuarioSistema: params.userName,
      usuarioSistemaId: params.userId,
      dataHora: now,
      dataCriacao: now,
    };
    addExchange(exchange);

    updates.destinoInstrumentoSai = destino;

    addLogEvent({
      action: 'auditoria_item_divergente',
      module: 'sistema',
      details: `Auditoria: Retirada sem reposição em ${currentItem.localNome} - ${currentItem.instrumentoCodigo} → ${destino} | Operador: ${params.operadorDigitado}`,
      entityType: 'instrumento',
      entityId: currentItem.instrumentoId,
      entityCode: currentItem.instrumentoCodigo,
      severity: 'warning',
      userName: params.userName,
      userId: params.userId,
    });
  } else if (params.resultado === 'ok') {
    addLogEvent({
      action: 'auditoria_item_ok',
      module: 'sistema',
      details: `Auditoria: Item OK`,
      severity: 'info',
      userName: params.userName,
      userId: params.userId,
    });
  }

  updateAuditItem(params.itemId, updates);
  // Track "última atualização" on the audit session for list ordering
  const currentItem = getAuditItemsBySession('').find(i => i.id === params.itemId);
  const auditId = currentItem?.auditId;
  if (auditId) {
    updateAuditSession(auditId, { dataAtualizacao: now });
  }
  markBackupOutdated();

  return { success: true, message: 'Resultado registrado.' };
}

// ============= CONCLUIR AUDITORIA =============

export function concludeAudit(sessionId: string, userId: string, userName: string): { success: boolean; message: string } {
  const items = getAuditItemsBySession(sessionId);
  const pending = items.filter(i => i.resultado === 'pendente');

  const status = pending.length > 0 ? 'concluida_com_pendencias' : 'concluida';

  updateAuditSession(sessionId, {
    status,
    dataConclusao: new Date().toISOString(),
    dataAtualizacao: new Date().toISOString(),
  });

  addLogEvent({
    action: 'auditoria_concluida',
    module: 'sistema',
    details: `Auditoria concluída (${status === 'concluida_com_pendencias' ? `com ${pending.length} pendências` : 'sem pendências'})`,
    severity: pending.length > 0 ? 'warning' : 'info',
    userName,
    userId,
  });

  markBackupOutdated();

  return {
    success: true,
    message: status === 'concluida_com_pendencias'
      ? `Auditoria concluída com ${pending.length} item(ns) pendente(s).`
      : 'Auditoria concluída com sucesso!',
  };
}
