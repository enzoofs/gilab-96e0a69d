// ============= HELPERS DE STATUS DE INSTRUMENTO =============

import type { InstrumentStatus } from '@/types';

export interface StatusBadgeProps {
  label: string;
  className: string;
}

/**
 * Retorna as props de badge para o status do instrumento
 * Cores semânticas com contraste para light/dark mode
 */
export function getStatusBadgeProps(status: InstrumentStatus): StatusBadgeProps {
  switch (status) {
    case 'disponivel':
      return {
        label: 'Disponível',
        className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20',
      };
    case 'em_uso':
      return {
        label: 'Em Uso',
        className: 'bg-violet-500/30 text-violet-700 dark:text-violet-300 border-violet-500/50 hover:bg-violet-500/40',
      };
    case 'calibracao':
      return {
        label: 'Calibração',
        className: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30 hover:bg-amber-500/20',
      };
    case 'manutencao':
      return {
        label: 'Manutenção',
        className: 'bg-orange-500/15 text-orange-700 dark:text-orange-400 border-orange-500/30 hover:bg-orange-500/20',
      };
    case 'inativo':
      return {
        label: 'Inativo',
        className: 'bg-gray-500/15 text-gray-600 dark:text-gray-400 border-gray-500/30 hover:bg-gray-500/20',
      };
    case 'descartado':
      return {
        label: 'Descartado',
        className: 'bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30 hover:bg-red-500/20',
      };
    default:
      return {
        label: status || 'Desconhecido',
        className: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400 border-gray-300',
      };
  }
}

/**
 * Lista de status disponíveis para selects/filtros
 */
export const INSTRUMENT_STATUS_OPTIONS: { value: InstrumentStatus; label: string }[] = [
  { value: 'disponivel', label: 'Disponível' },
  { value: 'em_uso', label: 'Em Uso' },
  { value: 'calibracao', label: 'Calibração' },
  { value: 'manutencao', label: 'Manutenção' },
  { value: 'inativo', label: 'Inativo' },
  { value: 'descartado', label: 'Descartado' },
];
