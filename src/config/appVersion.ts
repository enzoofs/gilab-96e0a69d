// Configuração central de versão do app
// Atualizar aqui a cada release

export const APP_NAME = "SGI Metrologia";
export const APP_VERSION = "1.8.7";
export const BUILD_DATE = "2026-04-13";

// Changelog das últimas versões (máximo 5 itens)
export const CHANGELOG = [
  "1.8.7 - Template de importação de calibrações atualizado: EMA e vencimento calculados automaticamente",
  "1.8.6 - EMA obtido automaticamente do tipo do instrumento na Nova Calibração (somente leitura)",
  "1.8.5 - Exportação de dados da tabela para XLSX respeitando filtros e módulo ativo",
  "1.8.4 - Ordenação padrão por código (TAG) alfanumérica natural em todas as listas",
  "1.8.0 - Dashboard separado por categoria: Instrumentos, Balanças e Amperímetros com métricas independentes",
  "1.7.4 - Autocomplete com busca por código/nome na seleção de instrumento em Nova Calibração",
  "1.7.3 - Novo status 'Descartado' para instrumentos removidos definitivamente do uso",
];

// Helper para exibir versão formatada
export const getVersionString = () => `v${APP_VERSION}`;
export const getFullVersionString = () => `${APP_NAME} ${getVersionString()}`;
