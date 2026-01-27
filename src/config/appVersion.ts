// Configuração central de versão do app
// Atualizar aqui a cada release

export const APP_NAME = "SGI Metrologia";
export const APP_VERSION = "1.5.6";
export const BUILD_DATE = "2026-01-27";

// Changelog das últimas versões (máximo 5 itens)
export const CHANGELOG = [
  "1.5.6 - Badges coloridas por status de instrumento; nova página 'Contagem' por tipo com alertas de estoque mínimo",
  "1.5.5 - Correção: tipos de instrumento agora vinculam corretamente na importação; nova página 'Mapa por Local' com impressão",
  "1.5.4 - Modal Registrar Manutenção padronizado; páginas de detalhes para Manutenções e Calibrações",
  "1.5.3 - Manutenções vinculadas ao status: ao colocar instrumento em manutenção, exige registro com descrição e aparece na aba Manutenções",
  "1.5.2 - Tabela de calibrações atualizada: exibe Erro/Incerteza/EMA/Resultado e Data de Vencimento com filtros",
];

// Helper para exibir versão formatada
export const getVersionString = () => `v${APP_VERSION}`;
export const getFullVersionString = () => `${APP_NAME} ${getVersionString()}`;
