// Configuração central de versão do app
// Atualizar aqui a cada release

export const APP_NAME = "SGI Metrologia";
export const APP_VERSION = "1.8.4";
export const BUILD_DATE = "2026-04-01";

// Changelog das últimas versões (máximo 5 itens)
export const CHANGELOG = [
  "1.8.3 - Correção definitiva do timeout de sessão: migração forçada de 15 para 40 minutos",
  "1.8.0 - Dashboard separado por categoria: Instrumentos, Balanças e Amperímetros com métricas independentes",
  "1.7.4 - Autocomplete com busca por código/nome na seleção de instrumento em Nova Calibração",
  "1.7.3 - Novo status 'Descartado' para instrumentos removidos definitivamente do uso",
  "1.7.1 - Modal de backup obrigatório na expiração de sessão; Destino 'Inativo' na troca de instrumentos",
  "1.7.0 - Modo Auditoria Interna: rodadas por máquina, conferência física, ações corretivas, impressão A4, backup integrado",
];

// Helper para exibir versão formatada
export const getVersionString = () => `v${APP_VERSION}`;
export const getFullVersionString = () => `${APP_NAME} ${getVersionString()}`;
