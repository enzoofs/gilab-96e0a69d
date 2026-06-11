// ============= FUNÇÕES DE CALIBRAÇÃO =============

import type { Calibration, CalibrationStatus, CalibrationResult, CriterioMesaResult, InstrumentType } from '@/types';
import { getCalibrationsByInstrument } from './storage';
import { addMonths, endOfMonth } from 'date-fns';

// ============= CRITÉRIO DA MESA (Mesa de Inspeção) =============

/**
 * Verifica se um tipo é "Mesa de Inspeção" (case-insensitive, tolerante a acentos).
 */
export function isMesaInspecao(type?: InstrumentType | null): boolean {
  if (!type?.nome) return false;
  const normalized = type.nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  return normalized.includes('mesa de inspecao') || normalized.includes('mesa inspecao');
}

/**
 * Extrai um valor numérico da string de faixa (ex: "0-6 m" → 6, "6,0" → 6).
 * Retorna o maior número encontrado (assume que representa a extensão da mesa).
 */
export function parseFaixaNumeric(faixa?: string | number | null): number | null {
  if (faixa == null) return null;
  if (typeof faixa === 'number') return faixa > 0 ? faixa : null;
  const matches = String(faixa).replace(/,/g, '.').match(/-?\d+(\.\d+)?/g);
  if (!matches || matches.length === 0) return null;
  const numbers = matches.map(Number).filter(n => !isNaN(n) && n > 0);
  if (numbers.length === 0) return null;
  return Math.max(...numbers);
}

/**
 * Calcula o Critério da Mesa = (|Erro| + Incerteza) / Faixa
 * Retorna null se faixa inválida ou dados insuficientes.
 */
export function calculateCriterioMesa(erro: number, incerteza: number, faixa: number): number | null {
  if (!faixa || faixa <= 0) return null;
  const erroTotal = Math.abs(erro) + incerteza;
  return erroTotal / faixa;
}

/**
 * Avalia se o Critério da Mesa está dentro do limite configurado.
 */
export function evaluateCriterioMesa(criterio: number, limite: number): CriterioMesaResult {
  return criterio <= limite ? 'conforme' : 'acima_limite';
}

/**
 * Retorna o limite (mm/m) do Critério da Mesa configurado no Tipo de Instrumento.
 * Apenas Mesas de Inspeção possuem este parâmetro. Retorna null se não aplicável.
 */
export function getCriterioMesaLimite(type?: InstrumentType | null): number | null {
  if (!isMesaInspecao(type)) return null;
  const v = type?.criterioMesaMmPorM;
  if (v == null || isNaN(Number(v)) || Number(v) <= 0) return null;
  return Number(v);
}

/**
 * Calcula snapshot do Critério da Mesa para registrar na calibração.
 * O limite é obtido do Tipo de Instrumento (criterioMesaMmPorM).
 * Retorna null se o instrumento não for Mesa de Inspeção, faltarem dados, ou
 * se o Tipo não tiver o Critério da Mesa configurado.
 */
export function buildCriterioMesaSnapshot(params: {
  erro?: number | null;
  incerteza?: number | null;
  instrumentType?: InstrumentType | null;
  faixa?: string | number | null;
}): { criterioMesa: number; limiteCriterioMesa: number; criterioMesaConforme: boolean } | null {
  const { erro, incerteza, instrumentType, faixa } = params;
  if (!isMesaInspecao(instrumentType)) return null;
  const limite = getCriterioMesaLimite(instrumentType);
  if (limite == null) return null;
  if (erro == null || incerteza == null || isNaN(Number(erro)) || isNaN(Number(incerteza))) return null;
  const faixaNum = parseFaixaNumeric(faixa);
  if (!faixaNum) return null;
  const criterio = calculateCriterioMesa(Number(erro), Number(incerteza), faixaNum);
  if (criterio == null) return null;
  return {
    criterioMesa: criterio,
    limiteCriterioMesa: limite,
    criterioMesaConforme: criterio <= limite,
  };
}

/**
 * Retorna o snapshot do Critério da Mesa salvo na calibração ou calcula em runtime
 * (compatibilidade com registros antigos). O limite atual é obtido do Tipo de Instrumento.
 * Retorna null se não aplicável.
 */
export function getCriterioMesaForDisplay(params: {
  calibration: { erro?: number; incerteza?: number; criterioMesa?: number; limiteCriterioMesa?: number; criterioMesaConforme?: boolean };
  instrumentType?: InstrumentType | null;
  faixa?: string | number | null;
}): { criterio: number; limite: number; conforme: boolean; historico: boolean } | null {
  const { calibration, instrumentType, faixa } = params;
  if (!isMesaInspecao(instrumentType)) return null;
  if (calibration.criterioMesa != null && calibration.limiteCriterioMesa != null && calibration.criterioMesaConforme != null) {
    return {
      criterio: calibration.criterioMesa,
      limite: calibration.limiteCriterioMesa,
      conforme: calibration.criterioMesaConforme,
      historico: true,
    };
  }
  // Fallback runtime usando o limite atual configurado no Tipo
  const limiteAtual = getCriterioMesaLimite(instrumentType);
  if (limiteAtual == null) return null;
  if (calibration.erro == null || calibration.incerteza == null) return null;
  const faixaNum = parseFaixaNumeric(faixa);
  if (!faixaNum) return null;
  const criterio = calculateCriterioMesa(calibration.erro, calibration.incerteza, faixaNum);
  if (criterio == null) return null;
  return { criterio, limite: limiteAtual, conforme: criterio <= limiteAtual, historico: false };
}



/**
 * Calcula a data de vencimento da calibração.
 * Regra: vencimento = último dia do mês correspondente após o período de validade.
 * Exemplo: Calibração em 02/02/2025 + 12 meses = 28/02/2026 (último dia de fevereiro)
 */
export function calculateExpirationDate(calibrationDate: Date, periodicityMonths: number): Date {
  const dateAfterPeriod = addMonths(calibrationDate, periodicityMonths);
  return endOfMonth(dateAfterPeriod);
}

/**
 * Calcula se a calibração é conforme baseado na regra: |Erro| + Incerteza ≤ EMA
 */
export function calculateConformity(erro: number, incerteza: number, ema: number): CalibrationResult {
  const erroAbsoluto = Math.abs(erro);
  return (erroAbsoluto + incerteza) <= ema ? 'conforme' : 'nao_conforme';
}

/**
 * Retorna a calibração vigente (mais recente válida) de um instrumento
 */
export function getVigentCalibration(instrumentId: string): Calibration | undefined {
  const calibrations = getCalibrationsByInstrument(instrumentId);
  if (calibrations.length === 0) return undefined;
  
  // Ordenar por data de calibração (mais recente primeiro)
  return calibrations.sort((a, b) => 
    new Date(b.dataCalibracao).getTime() - new Date(a.dataCalibracao).getTime()
  )[0];
}

/**
 * Calcula o status de calibração de um instrumento
 */
export function getCalibrationStatus(instrumentId: string): CalibrationStatus {
  const calibration = getVigentCalibration(instrumentId);
  
  if (!calibration) {
    return 'sem_calibracao';
  }
  
  // Se for não conforme, retorna imediatamente
  if (calibration.resultado === 'nao_conforme') {
    return 'nao_conforme';
  }
  
  const now = new Date();
  const dataVencimento = new Date(calibration.dataVencimento || calibration.proximaCalibracao || '');
  
  if (isNaN(dataVencimento.getTime())) {
    return 'sem_calibracao';
  }
  
  // Verificar se está vencida
  if (dataVencimento < now) {
    return 'vencida';
  }
  
  // Verificar se vence em 30 dias
  const diffDays = Math.ceil((dataVencimento.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 30) {
    return 'vence_em_breve';
  }
  
  return 'valida';
}

/**
 * Retorna dados de calibração formatados para exibição na tabela de instrumentos
 */
export function getCalibrationInfo(instrumentId: string): {
  status: CalibrationStatus;
  ultimaCalibracao?: string;
  dataVencimento?: string;
  diasParaVencer?: number;
} {
  const calibration = getVigentCalibration(instrumentId);
  const status = getCalibrationStatus(instrumentId);
  
  if (!calibration) {
    return { status };
  }
  
  const dataVencimento = calibration.dataVencimento || calibration.proximaCalibracao;
  let diasParaVencer: number | undefined;
  
  if (dataVencimento) {
    const now = new Date();
    const vencimento = new Date(dataVencimento);
    diasParaVencer = Math.ceil((vencimento.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  }
  
  return {
    status,
    ultimaCalibracao: calibration.dataCalibracao,
    dataVencimento,
    diasParaVencer,
  };
}

/**
 * Labels e estilos para status de calibração
 */
export const CALIBRATION_STATUS_CONFIG: Record<CalibrationStatus, { label: string; className: string; icon: string }> = {
  valida: { 
    label: 'Válida', 
    className: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400',
    icon: '🟢'
  },
  vence_em_breve: { 
    label: 'Vence em breve', 
    className: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400',
    icon: '🟡'
  },
  vencida: { 
    label: 'Vencida', 
    className: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400',
    icon: '🔴'
  },
  nao_conforme: { 
    label: 'Não conforme', 
    className: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400',
    icon: '❌'
  },
  sem_calibracao: { 
    label: 'Sem calibração', 
    className: 'bg-gray-100 text-gray-800 dark:bg-gray-900/30 dark:text-gray-400',
    icon: '⚪'
  },
};
