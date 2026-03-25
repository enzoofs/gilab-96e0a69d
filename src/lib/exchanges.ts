// ============= LÓGICA DE TROCAS =============

import { generateId, getInstrumentById, getInstrumentByTag, updateInstrument, addExchange, getLocationById, addLog } from './storage';
import { markBackupOutdated } from './backupStatus';
import type { Exchange, ExitDestination, InstrumentStatus } from '@/types';

export interface ExecuteExchangeParams {
  instrumentoSaiId?: string;
  instrumentoSaiDestino?: ExitDestination;
  instrumentoEntraCodigo?: string; // Busca por código (tag)
  localId: string;
  motivo: string;
  operador: string; // Nome digitado manualmente
  usuarioSistema: { id: string; nome: string }; // Usuário logado
  dataHora?: string; // Data/hora manual da troca
}

export interface ExecuteExchangeResult {
  success: boolean;
  message: string;
  exchange?: Exchange;
}

/**
 * Executa uma troca de instrumentos
 * 
 * Regras:
 * - Pelo menos um instrumento (sai ou entra) deve ser selecionado
 * - Instrumento que SAI: status atualizado conforme destino (disponivel, calibracao, manutencao)
 * - Instrumento que ENTRA: status automaticamente definido como em_uso
 */
export function executeExchange(params: ExecuteExchangeParams): ExecuteExchangeResult {
  const { instrumentoSaiId, instrumentoSaiDestino, instrumentoEntraCodigo, localId, motivo, operador, usuarioSistema } = params;

  // Validação: pelo menos um instrumento
  if (!instrumentoSaiId && !instrumentoEntraCodigo) {
    return {
      success: false,
      message: 'Pelo menos um instrumento deve ser selecionado (saída ou entrada).',
    };
  }

  // Validação: se há instrumento saindo, destino é obrigatório
  if (instrumentoSaiId && !instrumentoSaiDestino) {
    return {
      success: false,
      message: 'Selecione o destino do instrumento que está saindo.',
    };
  }

  // Validação: local obrigatório
  if (!localId) {
    return {
      success: false,
      message: 'Selecione o local/máquina da troca.',
    };
  }

  // Validação: motivo obrigatório
  if (!motivo.trim()) {
    return {
      success: false,
      message: 'Informe o motivo da troca.',
    };
  }

  // Validação: operador obrigatório
  if (!operador.trim()) {
    return {
      success: false,
      message: 'Informe o nome do operador.',
    };
  }

  // Buscar local
  const local = getLocationById(localId);
  if (!local) {
    return {
      success: false,
      message: 'Local não encontrado.',
    };
  }

  // Variáveis para o registro
  let instrumentoSaiCodigo: string | undefined;
  let instrumentoEntraCodigoFinal: string | undefined;
  let instrumentoEntraId: string | undefined;

  // Processar instrumento que SAI
  if (instrumentoSaiId) {
    const instrumento = getInstrumentById(instrumentoSaiId);
    if (!instrumento) {
      return {
        success: false,
        message: 'Instrumento de saída não encontrado.',
      };
    }

    instrumentoSaiCodigo = instrumento.tag;

    // Atualizar status do instrumento que sai
    const novoStatus: InstrumentStatus = instrumentoSaiDestino as InstrumentStatus;
    updateInstrument(instrumentoSaiId, {
      status: novoStatus,
      localAtualId: undefined, // Remove do local atual
    });
  }

  // Processar instrumento que ENTRA (busca por código/tag)
  if (instrumentoEntraCodigo && instrumentoEntraCodigo.trim()) {
    const instrumento = getInstrumentByTag(instrumentoEntraCodigo.trim());
    if (!instrumento) {
      return {
        success: false,
        message: `Instrumento com código "${instrumentoEntraCodigo}" não encontrado.`,
      };
    }

    if (instrumento.status !== 'disponivel') {
      return {
        success: false,
        message: `Instrumento "${instrumentoEntraCodigo}" não está disponível (status atual: ${instrumento.status}).`,
      };
    }

    instrumentoEntraCodigoFinal = instrumento.tag;
    instrumentoEntraId = instrumento.id;

    // Atualizar status do instrumento que entra para em_uso
    updateInstrument(instrumento.id, {
      status: 'em_uso',
      localAtualId: localId,
    });
  }

  // Criar registro de troca
  const now = new Date().toISOString();
  const dataHoraFinal = params.dataHora || now;
  const exchange: Exchange = {
    id: generateId(),
    tipo: 'troca_instrumento',
    instrumentoSaiId,
    instrumentoSaiCodigo,
    instrumentoSaiStatus: instrumentoSaiDestino,
    instrumentoEntraId,
    instrumentoEntraCodigo: instrumentoEntraCodigoFinal,
    localId,
    localNome: local.nome,
    motivo: motivo.trim(),
    operador: operador.trim(),
    usuarioSistema: usuarioSistema.nome,
    usuarioSistemaId: usuarioSistema.id,
    dataHora: dataHoraFinal,
    dataCriacao: now,
  };

  // Salvar troca
  addExchange(exchange);

  // Registrar log de auditoria
  const detalhes = buildExchangeLogDetails(exchange);
  addLog('troca_registrada', detalhes, usuarioSistema.nome, usuarioSistema.id);

  // Marcar backup como desatualizado
  markBackupOutdated();

  return {
    success: true,
    message: 'Troca realizada com sucesso!',
    exchange,
  };
}

/**
 * Constrói a descrição detalhada para o log de auditoria
 */
function buildExchangeLogDetails(exchange: Exchange): string {
  const parts: string[] = [];

  if (exchange.instrumentoSaiCodigo) {
    parts.push(`Saiu: ${exchange.instrumentoSaiCodigo} → ${formatStatus(exchange.instrumentoSaiStatus)}`);
  }

  if (exchange.instrumentoEntraCodigo) {
    parts.push(`Entrou: ${exchange.instrumentoEntraCodigo} → em uso`);
  }

  parts.push(`Local: ${exchange.localNome}`);
  parts.push(`Motivo: ${exchange.motivo}`);

  return parts.join(' | ');
}

function formatStatus(status?: string): string {
  switch (status) {
    case 'disponivel': return 'disponível';
    case 'calibracao': return 'calibração';
    case 'manutencao': return 'manutenção';
    case 'inativo': return 'inativo';
    case 'descartado': return 'descartado';
    default: return status || '';
  }
}
