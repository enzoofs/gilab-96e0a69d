// Configuração central de versão do app
// Atualizar aqui a cada release

export const APP_NAME = "SGI Metrologia";
export const APP_VERSION = "2.0.0";
export const BUILD_DATE = "2026-10-13";

// Changelog das últimas versões (máximo 5 itens)
export const CHANGELOG = [
  "2.0.0 - Calibrações: atualização automática de status/local restrita a Instrumentos e Amperímetros (Balanças e Máquinas permanecem inalteradas)",
  "1.9.9 - Calibrações: atualização automática do status e local do item após registro manual ou importação", 
  "1.9.8 - Importação de Calibrações: correção do mapeamento por cabeçalho para impedir deslocamento entre Certificado, Incerteza e demais campos",
  "1.9.7 - Importação de Calibrações: coluna 'N° Certificado' visível no preview, mapeamento ampliado de cabeçalhos e leitura sempre como texto (valor idêntico ao salvo)",
  "1.9.6 - Importação de Calibrações: N° Certificado sempre tratado como texto, preservando zeros à esquerda, pontos, hífens, barras e letras exatamente como na planilha",
  "1.9.5 - Auditoria Interna: gestão da lista (pesquisa, filtros por ano/situação, ordenação, fixar no topo, editar nome/descrição/observações, excluir com log)",
  "1.9.4 - Auditoria Interna: coluna 'Vencimento da Calibração' com cores por status, ordenação por vencimento e exibição na impressão",
  "1.9.3 - Critério da Mesa migrado para o cadastro do Tipo de Instrumento (campo próprio, como o EMA). Limite global removido das Configurações.",
];

// Helper para exibir versão formatada
export const getVersionString = () => `v${APP_VERSION}`;
export const getFullVersionString = () => `${APP_NAME} ${getVersionString()}`;
