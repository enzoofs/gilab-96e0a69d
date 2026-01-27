// Configuração central de versão do app
// Atualizar aqui a cada release

export const APP_NAME = "SGI Metrologia";
export const APP_VERSION = "1.4.2";
export const BUILD_DATE = "2026-01-27";

// Changelog das últimas versões (máximo 5 itens)
export const CHANGELOG = [
  "1.4.2 - Corrige importação: instrumentos persistidos em app_instrumentos com validação e relatório",
  "1.4.1 - Correção do match de tipos na importação de instrumentos",
  "1.4.0 - Versionamento centralizado, importação inteligente de tipos",
  "1.3.0 - Unidade Gauss (G) e categoria Magnético adicionadas",
  "1.2.0 - Modal de tipos com scroll e footer sticky",
];

// Helper para exibir versão formatada
export const getVersionString = () => `v${APP_VERSION}`;
export const getFullVersionString = () => `${APP_NAME} ${getVersionString()}`;
