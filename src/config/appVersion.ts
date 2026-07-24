// Configuração central de versão do app
// Atualizar aqui a cada release

export const APP_NAME = "SGI Metrologia";
export const APP_VERSION = "1.9.5";
export const BUILD_DATE = "2026-07-24";

// Changelog das últimas versões (máximo 5 itens)
export const CHANGELOG = [
  "1.9.5 - Auditoria Interna: gestão da lista (pesquisa, filtros por ano/situação, ordenação, fixar no topo, editar nome/descrição/observações, excluir com log)",
  "1.9.4 - Auditoria Interna: coluna 'Vencimento da Calibração' com cores por status, ordenação por vencimento e exibição na impressão",
  "1.9.3 - Critério da Mesa migrado para o cadastro do Tipo de Instrumento (campo próprio, como o EMA). Limite global removido das Configurações.",
  "1.9.2 - Critério da Mesa: rastreabilidade histórica (snapshot por calibração), aba Calibrações no instrumento, filtro, card no Dashboard e relatório de Mesas de Inspeção",
  "1.9.1 - Critério da Mesa: indicador interno para Mesas de Inspeção (limite configurável em Configurações → Calibração)",
];

// Helper para exibir versão formatada
export const getVersionString = () => `v${APP_VERSION}`;
export const getFullVersionString = () => `${APP_NAME} ${getVersionString()}`;
