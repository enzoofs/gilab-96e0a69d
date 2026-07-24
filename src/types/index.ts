// ============= TIPOS DO SISTEMA DE GESTÃO DE INSTRUMENTOS =============

// Perfis de usuário (espectador = auto-cadastro)
export type UserRole = 'admin' | 'operador' | 'espectador';

// Status do instrumento (atualizado)
export type InstrumentStatus = 'disponivel' | 'em_uso' | 'calibracao' | 'manutencao' | 'inativo' | 'descartado';

// Categoria de instrumento (usado para agrupamento visual)
export type InstrumentCategory = 'dimensional' | 'massa' | 'pressao' | 'temperatura' | 'torque' | 'eletrico' | 'magnetico' | 'outro';

// Categoria do item (instrumento, balança, amperímetro, máquina)
export type ItemCategory = 'instrumento' | 'balanca' | 'amperimetro' | 'maquina';

// Tecnologia do instrumento
export type InstrumentTechnology = 'analogico' | 'digital';

// Unidades de medição
export type MeasurementUnit = 'mm' | 'cm' | 'm' | 'kg' | 'g' | 'bar' | 'psi' | '°C' | '°F' | 'N' | 'Nm' | 'V' | 'A' | 'Ω' | 'G' | 'outro';

// ============= TIPOS DE INSTRUMENTO (CADASTRO COM PERIODICIDADE) =============

export interface InstrumentType {
  id: string;
  nome: string;
  categoria: InstrumentCategory;
  aplicavelPara: ItemCategory | 'todos';
  unidadeMedicao: MeasurementUnit;
  faixaTrabalho: string;
  resolucao?: string;
  erroMaximoAdmissivel?: number;
  /** Critério da Mesa (mm/m) — aplicável apenas a Mesas de Inspeção */
  criterioMesaMmPorM?: number;
  periodicidadeCalibracaoMeses?: number;
  requerCalibracao: boolean;
  minimoQuantidade?: number;
  descricao?: string;
  ativo: boolean;
  dataCriacao: string;
  dataAtualizacao: string;
}

// Resultado de calibração (conformidade metrológica)
export type CalibrationResult = 'conforme' | 'nao_conforme';

// Status da calibração do instrumento
export type CalibrationStatus = 'valida' | 'vence_em_breve' | 'vencida' | 'nao_conforme' | 'sem_calibracao';

// Tipo de manutenção (legado)
export type MaintenanceType = 'preventiva' | 'corretiva' | 'revisao' | 'ajuste';

// Status pós-manutenção (legado)
export type MaintenanceStatus = 'liberado' | 'nova_intervencao' | 'descartado';

// Status da manutenção (novo fluxo)
export type MaintenanceRecordStatus = 'aberta' | 'fechada';

// Condições de devolução
export type ReturnCondition = 'perfeito' | 'com_ressalvas' | 'necessita_manutencao';

// Tipo de local
export type LocationType = 'maquina' | 'setor' | 'pessoa';

// Destino de saída para troca
export type ExitDestination = 'disponivel' | 'calibracao' | 'manutencao' | 'inativo' | 'descartado';

// Tipos de ação para log (atualizado)
export type LogAction =
  | 'login_sucesso'
  | 'login_falha'
  | 'login_bloqueado'
  | 'bloqueio_por_tentativas'
  | 'usuario_bloqueado'
  | 'usuario_desbloqueado'
  | 'usuario_reativado'
  | 'logout'
  | 'sessao_expirada'
  | 'instrumento_criado'
  | 'instrumento_editado'
  | 'instrumento_deletado'
  | 'instrumento_status_mudou'
  | 'instrumentos_importados'
  | 'calibracao_registrada'
  | 'calibracao_editada'
  | 'calibracao_deletada'
  | 'retirada_registrada'
  | 'devolucao_registrada'
  | 'movimentacao_editada'
  | 'manutencao_registrada'
  | 'manutencao_editada'
  | 'manutencao_encerrada'
  | 'usuario_criado'
  | 'usuario_editado'
  | 'usuario_desativado'
  | 'usuario_ativado'
  | 'perfil_alterado'
  | 'senha_resetada'
  | 'senha_alterada'
  | 'backup_realizado'
  | 'backup_restaurado'
  | 'relatorio_exportado'
  | 'dados_exportados'
  | 'configuracao_alterada'
  | 'acesso_negado'
  | 'local_criado'
  | 'local_editado'
  | 'local_desativado'
  | 'troca_instrumento'
  | 'troca_registrada'
  | 'instrumento_ocultado'
  | 'instrumento_reexibido'
  | 'instrumento_deletado'
  | 'instrumento_restaurado'
  | 'instrumento_excluido_permanente'
  | 'auditoria_criada'
  | 'auditoria_item_ok'
  | 'auditoria_item_divergente'
  | 'auditoria_concluida'
  | 'auditoria_editada'
  | 'auditoria_excluida';

// ============= INTERFACES =============

export interface User {
  id: string;
  nome: string;
  usuario: string;
  email?: string;
  senhaHash: string;
  perfil: UserRole;
  ativo: boolean;
  forcarTrocaSenha: boolean;
  dataCriacao: string;
  ultimoAcesso?: string;
}

// Interface de Local
export interface Location {
  id: string;
  nome: string;
  tipo: LocationType;
  descricao?: string;
  ativo: boolean;
  dataCriacao: string;
  dataAtualizacao: string;
}

export interface Instrument {
  id: string;
  tag: string;
  nome: string;
  categoriaItem: ItemCategory;
  fabricante: string;
  modelo?: string;
  numeroSerie?: string;
  unidadeMedicao: MeasurementUnit;
  faixaMin?: number;
  faixaMax?: number;
  faixa?: string; // Ex: "0-150 mm" - campo texto livre
  resolucao?: string;
  classeExatidao?: string;
  tipoInstrumentoId: string; // Referência ao tipo de instrumento (com periodicidade)
  categoria?: InstrumentCategory; // Campo legado para compatibilidade
  tecnologia?: InstrumentTechnology; // analogico | digital
  localAtualId?: string; // Referência ao local atual
  localizacao?: string;
  departamento?: string;
  responsavel?: string;
  dataAquisicao?: string;
  valorAquisicao?: number;
  requerCalibracao: boolean;
  periodicidadeMeses?: number; // Campo legado - usar tipo.periodicidadeCalibracaoMeses
  laboratorioPreferencial?: string;
  fotoBase64?: string;
  manualBase64?: string;
  observacoes?: string;
  status: InstrumentStatus;
  oculto?: boolean;
  dataOcultacao?: string;
  ocultadoPorUsuarioId?: string;
  ocultadoPorUsuarioNome?: string;
  deletado?: boolean;
  dataDelecao?: string;
  deletadoPorUsuarioId?: string;
  deletadoPorUsuarioNome?: string;
  motivoDelecao?: string;
  dataCriacao: string;
  dataAtualizacao: string;
}

export interface Calibration {
  id: string;
  instrumentoId: string;
  dataCalibracao: string;
  dataVencimento: string;
  laboratorio: string;
  numeroCertificado?: string;
  // Dados metrológicos
  erro?: number;           // Erro de medição
  incerteza?: number;      // Incerteza expandida
  ema?: number;            // Erro Máximo Admissível
  resultado: CalibrationResult;  // conforme | nao_conforme
  certificadoBase64?: string;
  observacoes?: string;
  custo?: number;
  usuarioId: string;
  dataCriacao: string;
  // Campo legado (compatibilidade)
  proximaCalibracao?: string;
  // Critério da Mesa (apenas para Mesas de Inspeção) - snapshot histórico
  criterioMesa?: number;            // (|Erro| + Incerteza) / Faixa (mm/m)
  limiteCriterioMesa?: number;      // limite vigente no momento do registro
  criterioMesaConforme?: boolean;   // true = conforme; false = acima do limite
}

export interface Movement {
  id: string;
  instrumentoId: string;
  tipo: 'retirada' | 'devolucao';
  responsavel: string;
  dataRetirada: string;
  projetoOS?: string;
  localUso?: string;
  previsaoDevolucao?: string;
  dataDevolucao?: string;
  condicaoRetorno?: ReturnCondition;
  observacoesRetirada?: string;
  observacoesDevolucao?: string;
  usuarioId: string;
  dataCriacao: string;
}

// Interface Maintenance (legado - manter compatibilidade)
export interface Maintenance {
  id: string;
  instrumentoId: string;
  tipo: MaintenanceType;
  dataManutencao: string;
  descricaoProblema: string;
  executadoPor: string;
  empresaResponsavel?: string;
  pecasTrocadas?: string;
  custoTotal?: number;
  statusPos: MaintenanceStatus;
  comprovanteBase64?: string;
  observacoes?: string;
  usuarioId: string;
  dataCriacao: string;
}

// Nova interface de registro de manutenção (fluxo vinculado ao status)
export interface MaintenanceRecord {
  id: string;
  instrumentoId: string;
  instrumentoCodigo: string;
  instrumentoDescricao: string;
  descricao: string;              // OBRIGATÓRIO: descrição do problema/serviço
  destino?: string;               // Onde foi enviado (oficina, fornecedor, interno)
  dataEnvio?: string;             // Data de envio (ISO date)
  dataRetorno?: string;           // Data de retorno (ISO date)
  statusManutencao: MaintenanceRecordStatus;  // 'aberta' | 'fechada'
  observacoes?: string;
  usuarioSistemaId: string;
  usuarioSistemaNome: string;
  dataCriacao: string;
  dataAtualizacao: string;
}

// Interface de Troca (evento único de movimentação)
export interface Exchange {
  id: string;
  tipo: 'troca_instrumento';
  // Instrumento que sai (opcional)
  instrumentoSaiId?: string;
  instrumentoSaiCodigo?: string;
  instrumentoSaiStatus?: ExitDestination;
  // Instrumento que entra (opcional)
  instrumentoEntraId?: string;
  instrumentoEntraCodigo?: string;
  // Local da troca
  localId: string;
  localNome: string;
  // Dados obrigatórios
  motivo: string;
  operador: string;             // Nome digitado manualmente (operador físico)
  usuarioSistema: string;       // Nome do usuário logado no sistema
  usuarioSistemaId: string;     // ID do usuário logado
  dataHora: string;
  // Metadados
  dataCriacao: string;
}

// Módulo do sistema para logs
export type LogModule = 'usuarios' | 'instrumentos' | 'locais' | 'trocas' | 'calibracoes' | 'manutencoes' | 'backup' | 'sistema';

// Severidade do log
export type LogSeverity = 'info' | 'warning' | 'critical';

// Tipo de entidade referenciada
export type LogEntityType = 'instrumento' | 'local' | 'troca' | 'calibracao' | 'manutencao' | 'usuario' | 'tipo_instrumento';

// Diff de edição
export interface LogDiffEntry {
  campo: string;
  de: unknown;
  para: unknown;
}

export interface LogEntry {
  id: string;
  timestamp: string;
  usuarioNome: string;
  usuarioId: string;
  usuarioRole?: string;
  acao: LogAction;
  detalhes: string;
  instrumentoId?: string;
  // Campos expandidos
  module?: LogModule;
  entityType?: LogEntityType;
  entityId?: string;
  entityCode?: string;
  severity?: LogSeverity;
  diff?: LogDiffEntry[];
  meta?: Record<string, unknown>;
}

export interface AppConfig {
  versaoSistema: string;
  timeoutMinutos: number;
  backupAutomaticoAtivo: boolean;
  backupFrequenciaDias: number;
  ultimoBackup?: string;
  primeiroAcessoMostrado: boolean;
  /** @deprecated Mantido apenas para migração — o limite agora pertence ao Tipo de Instrumento. */
  limiteCriterioMesaMmPorM?: number;
  /** Flag interna: indica que o limite global foi migrado para os Tipos de Instrumento. */
  criterioMesaMigratedToTypes?: boolean;
}

// Resultado do Critério da Mesa (indicador interno - não altera resultado metrológico)
export type CriterioMesaResult = 'conforme' | 'acima_limite';

export interface BackupData {
  versao_sistema: string;
  data_backup: string;
  usuarios: User[];
  instrumentos: Instrument[];
  calibracoes: Calibration[];
  movimentacoes: Movement[];
  manutencoes: Maintenance[];
  manutencoesRecords?: MaintenanceRecord[];
  logs: LogEntry[];
  locais: Location[];
  trocas: Exchange[];
  tiposInstrumento: InstrumentType[];
  auditorias?: AuditSession[];
  auditoriaItens?: AuditItem[];
  configuracoes: AppConfig;
}

// ============= ESTADO DA APLICAÇÃO =============

export interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  sessionExpiry: string | null;
}

// ============= AUDITORIA INTERNA =============

export type AuditSessionStatus = 'em_andamento' | 'concluida' | 'concluida_com_pendencias';

export type AuditItemResult = 'pendente' | 'ok' | 'ressalva' | 'nao_encontrado' | 'sem_condicao';

export type AuditCorrectiveAction = 'nenhuma' | 'substituido' | 'retirado_sem_reposicao';

export interface AuditSession {
  id: string;
  titulo: string;
  descricao?: string;
  observacoes?: string;
  dataHoraCriacao: string;
  dataAtualizacao?: string;
  criadoPorId: string;
  criadoPorNome: string;
  filtroLocalIds: string[];
  filtroSomenteMaquinas: boolean;
  incluirInstrumentos: boolean;
  incluirBalancas: boolean;
  incluirAmperimetros: boolean;
  status: AuditSessionStatus;
  dataConclusao?: string;
  pinned?: boolean;
}

export interface AuditItem {
  id: string;
  auditId: string;
  localId: string;
  localNome: string;
  instrumentoId: string;
  instrumentoCodigo: string;
  instrumentoNome: string;
  tipoNome: string;
  categoriaItem?: string;
  faixa: string;
  unidade: string;
  statusCalibracaoSnapshot: string;
  resultado: AuditItemResult;
  observacaoAuditoria?: string;
  acaoCorretiva: AuditCorrectiveAction;
  substitutoInstrumentoId?: string;
  substitutoCodigo?: string;
  destinoInstrumentoSai?: ExitDestination;
  operadorDigitado?: string;
  usuarioSistemaId?: string;
  usuarioSistemaNome?: string;
  dataHoraConclusao?: string;
}
