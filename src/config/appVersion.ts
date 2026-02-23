// Configuração central de versão do app
// Atualizar aqui a cada release

export const APP_NAME = "SGI Metrologia";
export const APP_VERSION = "1.7.0";
export const BUILD_DATE = "2026-02-23";

// Changelog das últimas versões (máximo 5 itens)
export const CHANGELOG = [
  "1.7.0 - Modo Auditoria Interna: rodadas por máquina, conferência física, ações corretivas, impressão A4, backup integrado",
  "1.6.8 - Indicador visual de status do backup no header com toast de confirmação",
  "1.6.7 - Painel do Laboratório simplificado: visão resumida operacional com contabilização de status, calibrações e manutenções",
  "1.6.6 - Banner de backup inteligente (aviso global de alterações não salvas); Painel do Laboratório inicial",
  "1.6.5 - Ajuste manual de data/hora nas trocas de instrumentos (backdating)",
];

// Helper para exibir versão formatada
export const getVersionString = () => `v${APP_VERSION}`;
export const getFullVersionString = () => `${APP_NAME} ${getVersionString()}`;
