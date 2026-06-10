// Configuração central de versão do app
// Atualizar aqui a cada release

export const APP_NAME = "SGI Metrologia";
export const APP_VERSION = "1.9.2";
export const BUILD_DATE = "2026-06-10";

// Changelog das últimas versões (máximo 5 itens)
export const CHANGELOG = [
  "1.9.2 - Critério da Mesa: rastreabilidade histórica (snapshot por calibração), aba Calibrações no instrumento, filtro, card no Dashboard e relatório de Mesas de Inspeção",
  "1.9.1 - Critério da Mesa: indicador interno para Mesas de Inspeção (limite configurável em Configurações → Calibração)",
  "1.9.0 - Coluna EMA visível na tabela de Tipos de Instrumento (com unidade de medição)",
  "1.8.9 - Filtro por data da calibração com resumo de conformidade e integração com exportação",
  "1.8.8 - Painel detalhado de erros na importação de calibrações com rolagem e exportação de erros",
];

// Helper para exibir versão formatada
export const getVersionString = () => `v${APP_VERSION}`;
export const getFullVersionString = () => `${APP_NAME} ${getVersionString()}`;
