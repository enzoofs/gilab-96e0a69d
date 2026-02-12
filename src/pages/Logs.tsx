import { useState, useMemo, useCallback } from 'react';
import { getLogs, getUsers } from '@/lib/storage';
import type { LogEntry, LogModule, LogSeverity } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { FileText, Download, Search, Eye, AlertTriangle, AlertCircle, Info, ChevronLeft, ChevronRight, ExternalLink, ArrowUpDown } from 'lucide-react';
import { format, parseISO, subDays, startOfDay, endOfDay, isAfter, isBefore } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import * as XLSX from 'xlsx';

const PAGE_SIZE = 50;

// Infer module from action name for old logs that don't have module field
function inferModule(log: LogEntry): LogModule {
  if (log.module) return log.module;
  const a = log.acao;
  if (a.startsWith('login') || a.startsWith('logout') || a === 'sessao_expirada' || a.startsWith('bloqueio') || a.startsWith('usuario_bloqueado') || a.startsWith('usuario_desbloqueado')) return 'sistema';
  if (a.startsWith('usuario') || a.startsWith('perfil') || a.startsWith('senha')) return 'usuarios';
  if (a.startsWith('instrumento')) return 'instrumentos';
  if (a.startsWith('calibracao')) return 'calibracoes';
  if (a.startsWith('manutencao')) return 'manutencoes';
  if (a.startsWith('troca') || a.startsWith('retirada') || a.startsWith('devolucao') || a.startsWith('movimentacao')) return 'trocas';
  if (a.startsWith('local')) return 'locais';
  if (a.startsWith('backup') || a.startsWith('dados_exportados') || a.startsWith('relatorio')) return 'backup';
  return 'sistema';
}

function inferSeverity(log: LogEntry): LogSeverity {
  if (log.severity) return log.severity;
  const a = log.acao;
  if (a.includes('falha') || a.includes('bloqueado') || a.includes('negado') || a.includes('excluido_permanente')) return 'critical';
  if (a.includes('deletado') || a.includes('desativado') || a.includes('resetada') || a.includes('expirada')) return 'warning';
  return 'info';
}

const MODULE_LABELS: Record<LogModule, string> = {
  usuarios: 'Usuários',
  instrumentos: 'Instrumentos',
  locais: 'Locais',
  trocas: 'Trocas',
  calibracoes: 'Calibrações',
  manutencoes: 'Manutenções',
  backup: 'Backup',
  sistema: 'Sistema',
};

const ACTION_LABELS: Record<string, string> = {
  login_sucesso: 'Login',
  login_falha: 'Login Falha',
  login_bloqueado: 'Login Bloqueado',
  bloqueio_por_tentativas: 'Bloqueio por Tentativas',
  usuario_bloqueado: 'Usuário Bloqueado',
  usuario_desbloqueado: 'Usuário Desbloqueado',
  usuario_reativado: 'Usuário Reativado',
  logout: 'Logout',
  sessao_expirada: 'Sessão Expirada',
  instrumento_criado: 'Instrumento Criado',
  instrumento_editado: 'Instrumento Editado',
  instrumento_deletado: 'Instrumento Excluído',
  instrumento_status_mudou: 'Status Alterado',
  instrumentos_importados: 'Instrumentos Importados',
  instrumento_ocultado: 'Instrumento Ocultado',
  instrumento_reexibido: 'Instrumento Reexibido',
  instrumento_restaurado: 'Instrumento Restaurado',
  instrumento_excluido_permanente: 'Exclusão Permanente',
  calibracao_registrada: 'Calibração Registrada',
  calibracao_editada: 'Calibração Editada',
  calibracao_deletada: 'Calibração Excluída',
  retirada_registrada: 'Retirada Registrada',
  devolucao_registrada: 'Devolução Registrada',
  movimentacao_editada: 'Movimentação Editada',
  manutencao_registrada: 'Manutenção Registrada',
  manutencao_editada: 'Manutenção Editada',
  manutencao_encerrada: 'Manutenção Encerrada',
  usuario_criado: 'Usuário Criado',
  usuario_editado: 'Usuário Editado',
  usuario_desativado: 'Usuário Desativado',
  usuario_ativado: 'Usuário Ativado',
  perfil_alterado: 'Perfil Alterado',
  senha_resetada: 'Senha Resetada',
  senha_alterada: 'Senha Alterada',
  backup_realizado: 'Backup Realizado',
  backup_restaurado: 'Backup Restaurado',
  relatorio_exportado: 'Relatório Exportado',
  dados_exportados: 'Dados Exportados',
  configuracao_alterada: 'Configuração Alterada',
  acesso_negado: 'Acesso Negado',
  local_criado: 'Local Criado',
  local_editado: 'Local Editado',
  local_desativado: 'Local Desativado',
  troca_instrumento: 'Troca de Instrumento',
  troca_registrada: 'Troca Registrada',
};

function SeverityBadge({ severity }: { severity: LogSeverity }) {
  const config = {
    info: { label: 'Info', className: 'bg-primary/10 text-primary' },
    warning: { label: 'Aviso', className: 'bg-accent text-accent-foreground' },
    critical: { label: 'Crítico', className: 'bg-destructive/10 text-destructive' },
  };
  const c = config[severity];
  return <Badge variant="outline" className={c.className}>{c.label}</Badge>;
}

function SeverityIcon({ severity }: { severity: LogSeverity }) {
  if (severity === 'critical') return <AlertCircle className="w-4 h-4 text-destructive" />;
  if (severity === 'warning') return <AlertTriangle className="w-4 h-4 text-accent-foreground" />;
  return <Info className="w-4 h-4 text-primary" />;
}

export default function LogsPage() {
  const allLogs = useMemo(() => getLogs(), []);
  const users = useMemo(() => getUsers(), []);
  
  // Filters
  const [filterPeriod, setFilterPeriod] = useState<string>('7d');
  const [filterDateStart, setFilterDateStart] = useState('');
  const [filterDateEnd, setFilterDateEnd] = useState('');
  const [filterUser, setFilterUser] = useState('all');
  const [filterModule, setFilterModule] = useState('all');
  const [filterAction, setFilterAction] = useState('all');
  const [filterSeverity, setFilterSeverity] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortField, setSortField] = useState<'timestamp' | 'usuarioNome'>('timestamp');
  const [sortAsc, setSortAsc] = useState(false);
  
  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  
  // Detail modal
  const [selectedLog, setSelectedLog] = useState<LogEntry | null>(null);

  // Get unique actions from logs
  const uniqueActions = useMemo(() => {
    const actions = new Set(allLogs.map(l => l.acao));
    return Array.from(actions).sort();
  }, [allLogs]);

  // Get unique user names
  const uniqueUsers = useMemo(() => {
    const names = new Set(allLogs.map(l => l.usuarioNome));
    return Array.from(names).sort();
  }, [allLogs]);

  // Filter logs
  const filteredLogs = useMemo(() => {
    const now = new Date();
    let dateStart: Date | null = null;
    let dateEnd: Date | null = null;

    if (filterPeriod === 'today') {
      dateStart = startOfDay(now);
      dateEnd = endOfDay(now);
    } else if (filterPeriod === '7d') {
      dateStart = startOfDay(subDays(now, 7));
      dateEnd = endOfDay(now);
    } else if (filterPeriod === '30d') {
      dateStart = startOfDay(subDays(now, 30));
      dateEnd = endOfDay(now);
    } else if (filterPeriod === 'custom') {
      dateStart = filterDateStart ? startOfDay(parseISO(filterDateStart)) : null;
      dateEnd = filterDateEnd ? endOfDay(parseISO(filterDateEnd)) : null;
    }
    // 'all' = no date filter

    return allLogs.filter(log => {
      const logDate = new Date(log.timestamp);
      if (dateStart && isBefore(logDate, dateStart)) return false;
      if (dateEnd && isAfter(logDate, dateEnd)) return false;
      if (filterUser !== 'all' && log.usuarioNome !== filterUser) return false;
      if (filterModule !== 'all' && inferModule(log) !== filterModule) return false;
      if (filterAction !== 'all' && log.acao !== filterAction) return false;
      if (filterSeverity !== 'all' && inferSeverity(log) !== filterSeverity) return false;
      if (searchTerm) {
        const s = searchTerm.toLowerCase();
        const match = 
          log.detalhes.toLowerCase().includes(s) ||
          (log.entityCode?.toLowerCase().includes(s)) ||
          log.acao.toLowerCase().includes(s) ||
          log.usuarioNome.toLowerCase().includes(s);
        if (!match) return false;
      }
      return true;
    }).sort((a, b) => {
      let cmp = 0;
      if (sortField === 'timestamp') {
        cmp = new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
      } else {
        cmp = a.usuarioNome.localeCompare(b.usuarioNome);
      }
      return sortAsc ? cmp : -cmp;
    });
  }, [allLogs, filterPeriod, filterDateStart, filterDateEnd, filterUser, filterModule, filterAction, filterSeverity, searchTerm, sortField, sortAsc]);

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / PAGE_SIZE));
  const paginatedLogs = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredLogs.slice(start, start + PAGE_SIZE);
  }, [filteredLogs, currentPage]);

  // Reset page when filters change
  const handleFilterChange = useCallback((setter: (v: string) => void) => (v: string) => {
    setter(v);
    setCurrentPage(1);
  }, []);

  // Stats (last 7 days)
  const stats = useMemo(() => {
    const sevenDaysAgo = subDays(new Date(), 7);
    const recent = allLogs.filter(l => new Date(l.timestamp) >= sevenDaysAgo);
    const critical = recent.filter(l => inferSeverity(l) === 'critical');
    const lastLog = allLogs.length > 0
      ? allLogs.reduce((a, b) => new Date(a.timestamp) > new Date(b.timestamp) ? a : b)
      : null;
    return {
      total7d: recent.length,
      critical7d: critical.length,
      lastLog,
    };
  }, [allLogs]);

  // Export
  const exportLogs = (formatType: 'csv' | 'json' | 'xlsx') => {
    const data = filteredLogs.map(log => ({
      'Data/Hora': format(new Date(log.timestamp), 'dd/MM/yyyy HH:mm:ss', { locale: ptBR }),
      'Usuário': log.usuarioNome,
      'Módulo': MODULE_LABELS[inferModule(log)],
      'Ação': ACTION_LABELS[log.acao] || log.acao,
      'Detalhes': log.detalhes,
      'Entidade': log.entityCode || '',
      'Severidade': inferSeverity(log),
    }));

    if (formatType === 'json') {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      downloadBlob(blob, `logs-${format(new Date(), 'yyyy-MM-dd')}.json`);
    } else if (formatType === 'csv') {
      const BOM = '\uFEFF';
      const headers = Object.keys(data[0] || {}).join(';');
      const rows = data.map(row => Object.values(row).map(v => `"${String(v).replace(/"/g, '""')}"`).join(';'));
      const csv = BOM + [headers, ...rows].join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      downloadBlob(blob, `logs-${format(new Date(), 'yyyy-MM-dd')}.csv`);
    } else if (formatType === 'xlsx') {
      const ws = XLSX.utils.json_to_sheet(data);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Logs');
      XLSX.writeFile(wb, `logs-${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
    }
  };

  const downloadBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const toggleSort = (field: 'timestamp' | 'usuarioNome') => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const getEntityLink = (log: LogEntry): string | null => {
    const id = log.entityId || log.instrumentoId;
    if (!id) return null;
    const mod = inferModule(log);
    if (mod === 'instrumentos' && id) return `/instrumentos/${id}`;
    if (mod === 'calibracoes' && id) return `/calibracoes/${id}`;
    if (mod === 'manutencoes' && id) return `/manutencoes/${id}`;
    return null;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <FileText className="w-6 h-6" />
            Logs do Sistema
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Auditoria e histórico de ações</p>
        </div>
        <div className="flex items-center gap-2">
          <Select onValueChange={(v) => exportLogs(v as 'csv' | 'json' | 'xlsx')}>
            <SelectTrigger className="w-[180px]">
              <Download className="w-4 h-4 mr-2" />
              <SelectValue placeholder="Exportar logs" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="csv">CSV (;)</SelectItem>
              <SelectItem value="xlsx">Excel (.xlsx)</SelectItem>
              <SelectItem value="json">JSON</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Últimos 7 dias</p>
            <p className="text-2xl font-bold">{stats.total7d}</p>
            <p className="text-xs text-muted-foreground">ações registradas</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Ações críticas (7d)</p>
            <p className="text-2xl font-bold text-destructive">{stats.critical7d}</p>
            <p className="text-xs text-muted-foreground">falhas e bloqueios</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Última ação</p>
            <p className="text-sm font-medium truncate">
              {stats.lastLog ? (ACTION_LABELS[stats.lastLog.acao] || stats.lastLog.acao) : 'Nenhuma'}
            </p>
            <p className="text-xs text-muted-foreground">
              {stats.lastLog ? format(new Date(stats.lastLog.timestamp), "dd/MM/yyyy HH:mm", { locale: ptBR }) : '-'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {/* Period */}
            <div>
              <Label className="text-xs">Período</Label>
              <Select value={filterPeriod} onValueChange={handleFilterChange(setFilterPeriod)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="today">Hoje</SelectItem>
                  <SelectItem value="7d">7 dias</SelectItem>
                  <SelectItem value="30d">30 dias</SelectItem>
                  <SelectItem value="all">Todos</SelectItem>
                  <SelectItem value="custom">Personalizado</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* User */}
            <div>
              <Label className="text-xs">Usuário</Label>
              <Select value={filterUser} onValueChange={handleFilterChange(setFilterUser)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  {uniqueUsers.map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            {/* Module */}
            <div>
              <Label className="text-xs">Módulo</Label>
              <Select value={filterModule} onValueChange={handleFilterChange(setFilterModule)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  {Object.entries(MODULE_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            {/* Action */}
            <div>
              <Label className="text-xs">Ação</Label>
              <Select value={filterAction} onValueChange={handleFilterChange(setFilterAction)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas</SelectItem>
                  {uniqueActions.map(a => <SelectItem key={a} value={a}>{ACTION_LABELS[a] || a}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            {/* Severity */}
            <div>
              <Label className="text-xs">Severidade</Label>
              <Select value={filterSeverity} onValueChange={handleFilterChange(setFilterSeverity)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas</SelectItem>
                  <SelectItem value="info">Info</SelectItem>
                  <SelectItem value="warning">Aviso</SelectItem>
                  <SelectItem value="critical">Crítico</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Search */}
            <div>
              <Label className="text-xs">Busca</Label>
              <div className="relative">
                <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input 
                  placeholder="Buscar..." 
                  value={searchTerm} 
                  onChange={e => { setSearchTerm(e.target.value); setCurrentPage(1); }}
                  className="pl-8"
                />
              </div>
            </div>
          </div>

          {/* Custom date range */}
          {filterPeriod === 'custom' && (
            <div className="flex gap-3 mt-3">
              <div>
                <Label className="text-xs">De</Label>
                <Input type="date" value={filterDateStart} onChange={e => { setFilterDateStart(e.target.value); setCurrentPage(1); }} />
              </div>
              <div>
                <Label className="text-xs">Até</Label>
                <Input type="date" value={filterDateEnd} onChange={e => { setFilterDateEnd(e.target.value); setCurrentPage(1); }} />
              </div>
            </div>
          )}

          <p className="text-xs text-muted-foreground mt-2">{filteredLogs.length} log(s) encontrado(s)</p>
        </CardContent>
      </Card>

      {/* Table */}
      <div className="rounded-md border overflow-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[160px] cursor-pointer" onClick={() => toggleSort('timestamp')}>
                <span className="flex items-center gap-1">Data/Hora <ArrowUpDown className="w-3 h-3" /></span>
              </TableHead>
              <TableHead className="cursor-pointer" onClick={() => toggleSort('usuarioNome')}>
                <span className="flex items-center gap-1">Usuário <ArrowUpDown className="w-3 h-3" /></span>
              </TableHead>
              <TableHead>Módulo</TableHead>
              <TableHead>Ação</TableHead>
              <TableHead className="hidden md:table-cell">Detalhes</TableHead>
              <TableHead className="hidden lg:table-cell">Entidade</TableHead>
              <TableHead>Sev.</TableHead>
              <TableHead className="w-[50px]" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginatedLogs.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                  Nenhum log encontrado para os filtros selecionados
                </TableCell>
              </TableRow>
            ) : paginatedLogs.map(log => {
              const mod = inferModule(log);
              const sev = inferSeverity(log);
              return (
                <TableRow key={log.id} className={sev === 'critical' ? 'bg-destructive/5' : ''}>
                  <TableCell className="text-xs font-mono whitespace-nowrap">
                    {format(new Date(log.timestamp), 'dd/MM/yy HH:mm:ss')}
                  </TableCell>
                  <TableCell className="text-sm">{log.usuarioNome}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-xs">{MODULE_LABELS[mod]}</Badge>
                  </TableCell>
                  <TableCell className="text-sm">{ACTION_LABELS[log.acao] || log.acao}</TableCell>
                  <TableCell className="hidden md:table-cell text-xs text-muted-foreground max-w-[300px] truncate">
                    {log.detalhes}
                  </TableCell>
                  <TableCell className="hidden lg:table-cell text-xs font-mono">
                    {log.entityCode || ''}
                  </TableCell>
                  <TableCell><SeverityBadge severity={sev} /></TableCell>
                  <TableCell>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setSelectedLog(log)}>
                      <Eye className="w-4 h-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Página {currentPage} de {totalPages}
          </p>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" disabled={currentPage <= 1} onClick={() => setCurrentPage(p => p - 1)}>
              <ChevronLeft className="w-4 h-4" /> Anterior
            </Button>
            <Button variant="outline" size="sm" disabled={currentPage >= totalPages} onClick={() => setCurrentPage(p => p + 1)}>
              Próxima <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      <Dialog open={!!selectedLog} onOpenChange={() => setSelectedLog(null)}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <SeverityIcon severity={selectedLog ? inferSeverity(selectedLog) : 'info'} />
              Detalhes do Log
            </DialogTitle>
            <DialogDescription>
              {selectedLog ? (ACTION_LABELS[selectedLog.acao] || selectedLog.acao) : ''}
            </DialogDescription>
          </DialogHeader>
          {selectedLog && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">Data/Hora</p>
                  <p className="font-mono">{format(new Date(selectedLog.timestamp), "dd/MM/yyyy HH:mm:ss", { locale: ptBR })}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Usuário</p>
                  <p>{selectedLog.usuarioNome}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Módulo</p>
                  <Badge variant="outline">{MODULE_LABELS[inferModule(selectedLog)]}</Badge>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Severidade</p>
                  <SeverityBadge severity={inferSeverity(selectedLog)} />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Ação</p>
                  <p>{ACTION_LABELS[selectedLog.acao] || selectedLog.acao}</p>
                </div>
                {(selectedLog.entityCode || selectedLog.entityId || selectedLog.instrumentoId) && (
                  <div>
                    <p className="text-xs text-muted-foreground">Entidade</p>
                    <p className="font-mono text-xs">
                      {selectedLog.entityType && <span className="text-muted-foreground">{selectedLog.entityType}: </span>}
                      {selectedLog.entityCode || selectedLog.entityId || selectedLog.instrumentoId}
                    </p>
                  </div>
                )}
              </div>

              <Separator />

              <div>
                <p className="text-xs text-muted-foreground mb-1">Detalhes</p>
                <p className="text-sm bg-muted rounded p-3">{selectedLog.detalhes}</p>
              </div>

              {/* Diff */}
              {selectedLog.diff && selectedLog.diff.length > 0 && (
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Alterações</p>
                  <div className="bg-muted rounded p-3 space-y-2">
                    {selectedLog.diff.map((d, i) => (
                      <div key={i} className="text-xs">
                        <span className="font-medium">{d.campo}:</span>{' '}
                        <span className="text-destructive line-through">{String(d.de ?? '(vazio)')}</span>{' → '}
                        <span className="text-primary font-medium">{String(d.para ?? '(vazio)')}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Link to entity */}
              {getEntityLink(selectedLog) && (
                <Button variant="outline" size="sm" asChild>
                  <a href={getEntityLink(selectedLog)!}>
                    <ExternalLink className="w-4 h-4 mr-2" />
                    Abrir entidade
                  </a>
                </Button>
              )}

              <div className="text-xs text-muted-foreground">
                ID: {selectedLog.id}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
