// Configuração central de versão do app
// Atualizar aqui a cada release

export const APP_NAME = "SGI Metrologia";
export const APP_VERSION = "1.6.8";
export const BUILD_DATE = "2026-02-20";

// Changelog das últimas versões (máximo 5 itens)
export const CHANGELOG = [
  "1.6.8 - Indicador visual de status do backup no header com toast de confirmação",
  "1.6.7 - Painel do Laboratório simplificado: visão resumida operacional com contabilização de status, calibrações e manutenções",
  "1.6.6 - Banner de backup inteligente (aviso global de alterações não salvas); Painel do Laboratório inicial",
  "1.6.5 - Ajuste manual de data/hora nas trocas de instrumentos (backdating)",
  "1.6.4 - Módulo de Logs completo com auditoria, filtros avançados e exportação",
  "1.6.3 - Correção no restore de backup: preservação de vínculos com locais",
  "1.6.2 - Exclusão segura (soft delete e permanent delete) com restauração na importação",
];

// Helper para exibir versão formatada
export const getVersionString = () => `v${APP_VERSION}`;
export const getFullVersionString = () => `${APP_NAME} ${getVersionString()}`;
