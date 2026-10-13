// ============= ATUALIZAÇÃO AUTOMÁTICA APÓS REGISTRO DE CALIBRAÇÃO =============
// Regras:
// - Item em CALIBRAÇÃO  -> status DISPONÍVEL (local inalterado)
// - Item EM USO         -> status DISPONÍVEL + local "LABORATÓRIO (LIVRE)"
// - MANUTENÇÃO / INATIVO / DESCARTADO -> nada é alterado
// Nunca altera dados históricos da calibração.

import type { Instrument, Location } from '@/types';
import {
  getInstrumentById,
  updateInstrument,
  getLocations,
  addLocation,
  generateId,
  addLog,
} from './storage';

export const LAB_LIVRE_NOME = 'LABORATÓRIO (LIVRE)';

function normalize(v: string): string {
  return v
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/gi, '')
    .toLowerCase();
}

/** Retorna o local "LABORATÓRIO (LIVRE)" já cadastrado; cria apenas se não existir. */
export function getOrCreateLabLivreLocation(): Location {
  const target = normalize(LAB_LIVRE_NOME);
  const existing = getLocations().find(l => normalize(l.nome) === target);
  if (existing) return existing;

  const now = new Date().toISOString();
  const location: Location = {
    id: generateId(),
    nome: LAB_LIVRE_NOME,
    tipo: 'setor',
    descricao: 'Local padrão para itens liberados após calibração',
    ativo: true,
    dataCriacao: now,
    dataAtualizacao: now,
  };
  addLocation(location);
  return location;
}

export interface PostCalibrationUpdateResult {
  changed: boolean;
  statusAnterior?: Instrument['status'];
  novoStatus?: Instrument['status'];
  localAlterado?: boolean;
}

/**
 * Aplica as regras automáticas de status/local a um item após uma calibração
 * ser registrada com sucesso. Funciona para qualquer categoria de item
 * (instrumento, balança, amperímetro, máquina).
 */
export function applyPostCalibrationUpdate(
  instrumentId: string,
  usuario?: { id?: string; nome?: string }
): PostCalibrationUpdateResult {
  const instrument = getInstrumentById(instrumentId);
  if (!instrument) return { changed: false };

  const statusAnterior = instrument.status;

  // Balanças e Aferições de Máquinas: calibração apenas renova validade — status/local inalterados
  const categoria = instrument.categoriaItem || 'instrumento';
  if (categoria !== 'instrumento' && categoria !== 'amperimetro') {
    return { changed: false, statusAnterior };
  }
  if (statusAnterior !== 'calibracao' && statusAnterior !== 'em_uso') {
    return { changed: false, statusAnterior };
  }

  const updates: Partial<Instrument> = { status: 'disponivel' };
  let localAlterado = false;

  if (statusAnterior === 'em_uso') {
    const lab = getOrCreateLabLivreLocation();
    if (instrument.localAtualId !== lab.id) {
      updates.localAtualId = lab.id;
      updates.localizacao = lab.nome;
      localAlterado = true;
    }
  }

  updateInstrument(instrumentId, updates);

  addLog(
    'instrumento_status_mudou',
    `Após registro de calibração: "${instrument.tag}" alterado de ${statusAnterior === 'em_uso' ? 'Em uso' : 'Calibração'} para Disponível${localAlterado ? ` e local definido como ${LAB_LIVRE_NOME}` : ''}`,
    usuario?.nome || 'Sistema',
    usuario?.id || '',
    instrumentId
  );

  return { changed: true, statusAnterior, novoStatus: 'disponivel', localAlterado };
}
