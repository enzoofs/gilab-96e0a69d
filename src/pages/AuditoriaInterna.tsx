import { useState, useMemo, useCallback } from 'react';
import { naturalCompare } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import {
  getAuditSessions,
  getAuditItemsBySession,
  getLocations,
  getInstruments,
  generateId,
  updateAuditSession,
  deleteAuditSession,
  addLogEvent,
} from '@/lib/storage';
import { createAuditSession, registerAuditResult, concludeAudit } from '@/lib/audit';
import { CALIBRATION_STATUS_CONFIG, getCalibrationInfo } from '@/lib/calibration';
import type {
  AuditSession,
  AuditItem,
  AuditItemResult,
  AuditCorrectiveAction,
  ExitDestination,
  CalibrationStatus,
} from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { toast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  ClipboardCheck, Plus, Printer, Check, AlertTriangle, XCircle, Ban,
  ArrowLeft, Search, FileText, Pencil, Trash2, Pin, PinOff,
} from 'lucide-react';

type View = 'list' | 'create' | 'execute';

export default function AuditoriaInternaPage() {
  const { user } = useAuth();
  const [view, setView] = useState<View>('list');
  const [sessions, setSessions] = useState<AuditSession[]>(getAuditSessions());
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);

  const refresh = useCallback(() => setSessions(getAuditSessions()), []);

  const openSession = (id: string) => {
    setActiveSessionId(id);
    setView('execute');
  };

  if (view === 'create') {
    return <CreateAuditView
      user={user!}
      onCreated={(id) => { refresh(); setActiveSessionId(id); setView('execute'); }}
      onCancel={() => setView('list')}
    />;
  }

  if (view === 'execute' && activeSessionId) {
    return <ExecuteAuditView
      sessionId={activeSessionId}
      user={user!}
      onBack={() => { refresh(); setView('list'); }}
    />;
  }

  // LIST VIEW
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <ClipboardCheck className="w-6 h-6" /> Auditoria Interna
          </h1>
          <p className="text-muted-foreground text-sm">Conferência física de instrumentos alocados em máquinas</p>
        </div>
        {(user?.perfil === 'admin' || user?.perfil === 'operador') && (
          <Button onClick={() => setView('create')} className="gap-2">
            <Plus className="w-4 h-4" /> Nova Auditoria
          </Button>
        )}
      </div>

      {sessions.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            Nenhuma auditoria registrada. Clique em "Nova Auditoria" para iniciar.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {[...sessions].sort((a, b) => new Date(b.dataHoraCriacao).getTime() - new Date(a.dataHoraCriacao).getTime()).map(s => (
            <Card key={s.id} className="cursor-pointer hover:bg-muted/50 transition-colors" onClick={() => openSession(s.id)}>
              <CardContent className="py-4 flex items-center justify-between">
                <div className="space-y-1">
                  <div className="font-semibold">{s.titulo}</div>
                  <div className="text-sm text-muted-foreground">
                    {format(new Date(s.dataHoraCriacao), "dd/MM/yyyy HH:mm", { locale: ptBR })} — {s.criadoPorNome}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <AuditStatusBadge status={s.status} />
                  <Button variant="outline" size="sm" onClick={(e) => { e.stopPropagation(); openSession(s.id); }}>
                    Abrir
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

// ============= STATUS BADGE =============

function AuditStatusBadge({ status }: { status: AuditSession['status'] }) {
  const config = {
    em_andamento: { label: 'Em andamento', className: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400' },
    concluida: { label: 'Concluída', className: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400' },
    concluida_com_pendencias: { label: 'Com pendências', className: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400' },
  };
  const c = config[status];
  return <Badge variant="outline" className={c.className}>{c.label}</Badge>;
}

// ============= CREATE VIEW =============

function CreateAuditView({ user, onCreated, onCancel }: {
  user: { id: string; nome: string };
  onCreated: (id: string) => void;
  onCancel: () => void;
}) {
  const [titulo, setTitulo] = useState(`Auditoria ${format(new Date(), "dd/MM/yyyy")}`);
  const [somenteMaquinas, setSomenteMaquinas] = useState(true);
  const [selectedLocals, setSelectedLocals] = useState<string[]>([]);
  const [filterText, setFilterText] = useState('');
  const [incluirInstrumentos, setIncluirInstrumentos] = useState(true);
  const [incluirBalancas, setIncluirBalancas] = useState(false);
  const [incluirAmperimetros, setIncluirAmperimetros] = useState(false);

  const locations = useMemo(() => {
    let locs = getLocations().filter(l => l.ativo);
    if (somenteMaquinas) locs = locs.filter(l => l.tipo === 'maquina');
    return locs.sort((a, b) => a.nome.localeCompare(b.nome));
  }, [somenteMaquinas]);

  const filteredLocations = useMemo(() => {
    if (!filterText) return locations;
    const lower = filterText.toLowerCase();
    return locations.filter(l => l.nome.toLowerCase().includes(lower));
  }, [locations, filterText]);

  const toggleLocal = (id: string) => {
    setSelectedLocals(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const selectAll = () => setSelectedLocals(locations.map(l => l.id));
  const deselectAll = () => setSelectedLocals([]);

  const handleCreate = () => {
    if (!titulo.trim()) {
      toast({ title: 'Informe o título da auditoria', variant: 'destructive' });
      return;
    }
    if (!incluirInstrumentos && !incluirBalancas && !incluirAmperimetros) {
      toast({ title: 'Selecione pelo menos um tipo para auditoria', variant: 'destructive' });
      return;
    }
    const { session, itemCount } = createAuditSession({
      titulo: titulo.trim(),
      localIds: selectedLocals,
      somenteMaquinas,
      incluirInstrumentos,
      incluirBalancas,
      incluirAmperimetros,
      userId: user.id,
      userName: user.nome,
    });
    toast({ title: `Auditoria criada com ${itemCount} itens` });
    onCreated(session.id);
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={onCancel}><ArrowLeft className="w-4 h-4" /></Button>
        <h1 className="text-2xl font-bold">Nova Auditoria</h1>
      </div>

      <div className="space-y-4">
        <div className="space-y-2">
          <Label>Título</Label>
          <Input value={titulo} onChange={e => setTitulo(e.target.value)} />
        </div>

        <div className="flex items-center gap-2">
          <Checkbox id="somenteMaquinas" checked={somenteMaquinas} onCheckedChange={(v) => setSomenteMaquinas(!!v)} />
          <Label htmlFor="somenteMaquinas">Somente máquinas</Label>
        </div>

        <div className="space-y-2">
          <Label>Tipos incluídos na auditoria</Label>
          <div className="flex flex-col gap-2 pl-1">
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <Checkbox checked={incluirInstrumentos} onCheckedChange={(v) => setIncluirInstrumentos(!!v)} />
              Instrumentos
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <Checkbox checked={incluirBalancas} onCheckedChange={(v) => setIncluirBalancas(!!v)} />
              Balanças
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <Checkbox checked={incluirAmperimetros} onCheckedChange={(v) => setIncluirAmperimetros(!!v)} />
              Amperímetros
            </label>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label>Locais ({selectedLocals.length} de {locations.length} selecionados)</Label>
            <div className="flex gap-2">
              <Button variant="link" size="sm" onClick={selectAll}>Selecionar todos</Button>
              <Button variant="link" size="sm" onClick={deselectAll}>Limpar</Button>
            </div>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
            <Input className="pl-9" placeholder="Filtrar locais..." value={filterText} onChange={e => setFilterText(e.target.value)} />
          </div>
          <div className="border rounded-md max-h-64 overflow-y-auto p-2 space-y-1">
            {filteredLocations.map(l => (
              <label key={l.id} className="flex items-center gap-2 px-2 py-1.5 hover:bg-muted rounded cursor-pointer text-sm">
                <Checkbox checked={selectedLocals.includes(l.id)} onCheckedChange={() => toggleLocal(l.id)} />
                {l.nome}
                <Badge variant="outline" className="ml-auto text-xs">{l.tipo}</Badge>
              </label>
            ))}
            {filteredLocations.length === 0 && <p className="text-sm text-muted-foreground text-center py-4">Nenhum local encontrado</p>}
          </div>
        </div>

        <Button className="w-full gap-2" onClick={handleCreate}>
          <ClipboardCheck className="w-4 h-4" /> Gerar Lista de Auditoria
        </Button>
      </div>
    </div>
  );
}

// ============= EXECUTE VIEW =============

function ExecuteAuditView({ sessionId, user, onBack }: {
  sessionId: string;
  user: { id: string; nome: string; perfil?: string };
  onBack: () => void;
}) {
  const [session, setSession] = useState(() => getAuditSessions().find(s => s.id === sessionId)!);
  const [items, setItems] = useState(() => getAuditItemsBySession(sessionId));
  const [actionDialog, setActionDialog] = useState<AuditItem | null>(null);
  const [concludeDialogOpen, setConcludeDialogOpen] = useState(false);
  const [sortMode, setSortMode] = useState<'codigo' | 'vencimento'>('codigo');

  const refreshItems = useCallback(() => {
    setItems(getAuditItemsBySession(sessionId));
    setSession(getAuditSessions().find(s => s.id === sessionId)!);
  }, [sessionId]);

  const isEditable = session?.status === 'em_andamento';

  // Calibration info per item (vigent calibration)
  const calInfoById = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getCalibrationInfo>>();
    items.forEach(i => map.set(i.id, getCalibrationInfo(i.instrumentoId)));
    return map;
  }, [items]);

  const statusPriority: Record<CalibrationStatus, number> = {
    vencida: 0, nao_conforme: 0, vence_em_breve: 1, valida: 2, sem_calibracao: 3,
  };

  // Group by location
  const grouped = useMemo(() => {
    const map = new Map<string, { localNome: string; items: AuditItem[] }>();
    items.forEach(item => {
      if (!map.has(item.localId)) {
        map.set(item.localId, { localNome: item.localNome, items: [] });
      }
      map.get(item.localId)!.items.push(item);
    });
    map.forEach(group => {
      group.items.sort((a, b) => {
        if (sortMode === 'vencimento') {
          const ia = calInfoById.get(a.id);
          const ib = calInfoById.get(b.id);
          const pa = statusPriority[(ia?.status ?? 'sem_calibracao') as CalibrationStatus];
          const pb = statusPriority[(ib?.status ?? 'sem_calibracao') as CalibrationStatus];
          if (pa !== pb) return pa - pb;
          const da = ia?.dataVencimento ? new Date(ia.dataVencimento).getTime() : Infinity;
          const db = ib?.dataVencimento ? new Date(ib.dataVencimento).getTime() : Infinity;
          if (da !== db) return da - db;
        }
        return naturalCompare(a.instrumentoCodigo, b.instrumentoCodigo);
      });
    });
    return Array.from(map.entries()).sort((a, b) => a[1].localNome.localeCompare(b[1].localNome));
  }, [items, sortMode, calInfoById]);

  const stats = useMemo(() => {
    const total = items.length;
    const ok = items.filter(i => i.resultado === 'ok').length;
    const pending = items.filter(i => i.resultado === 'pendente').length;
    const divergent = total - ok - pending;
    return { total, ok, pending, divergent };
  }, [items]);

  const handleQuickOk = (item: AuditItem) => {
    const result = registerAuditResult({
      itemId: item.id,
      resultado: 'ok',
      userId: user.id,
      userName: user.nome,
    });
    if (result.success) refreshItems();
    else toast({ title: result.message, variant: 'destructive' });
  };

  const handleConclude = () => {
    const result = concludeAudit(sessionId, user.id, user.nome);
    toast({ title: result.message });
    refreshItems();
    setConcludeDialogOpen(false);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between print:hidden">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft className="w-4 h-4" /></Button>
          <div>
            <h1 className="text-2xl font-bold">{session.titulo}</h1>
            <p className="text-sm text-muted-foreground">
              {format(new Date(session.dataHoraCriacao), "dd/MM/yyyy HH:mm", { locale: ptBR })} — {session.criadoPorNome}
            </p>
          </div>
          <AuditStatusBadge status={session.status} />
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" className="gap-1.5" onClick={handlePrint}>
            <Printer className="w-4 h-4" /> Imprimir
          </Button>
          {isEditable && (
            <Button size="sm" className="gap-1.5" onClick={() => setConcludeDialogOpen(true)}>
              <Check className="w-4 h-4" /> Concluir
            </Button>
          )}
        </div>
      </div>

      {/* Print Header */}
      <div className="hidden print:block mb-6">
        <h1 className="text-xl font-bold">{session.titulo}</h1>
        <p className="text-sm">Data: {format(new Date(session.dataHoraCriacao), "dd/MM/yyyy HH:mm")} — Criado por: {session.criadoPorNome}</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 print:grid-cols-4">
        <Card><CardContent className="py-3 text-center"><div className="text-2xl font-bold">{stats.total}</div><div className="text-xs text-muted-foreground">Total</div></CardContent></Card>
        <Card><CardContent className="py-3 text-center"><div className="text-2xl font-bold text-green-600">{stats.ok}</div><div className="text-xs text-muted-foreground">OK</div></CardContent></Card>
        <Card><CardContent className="py-3 text-center"><div className="text-2xl font-bold text-yellow-600">{stats.pending}</div><div className="text-xs text-muted-foreground">Pendentes</div></CardContent></Card>
        <Card><CardContent className="py-3 text-center"><div className="text-2xl font-bold text-red-600">{stats.divergent}</div><div className="text-xs text-muted-foreground">Divergências</div></CardContent></Card>
      </div>

      {/* Sort control */}
      <div className="flex items-center gap-2 print:hidden">
        <Label className="text-xs text-muted-foreground">Ordenar por:</Label>
        <Select value={sortMode} onValueChange={(v) => setSortMode(v as 'codigo' | 'vencimento')}>
          <SelectTrigger className="h-8 w-56"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="codigo">Código do instrumento</SelectItem>
            <SelectItem value="vencimento">Vencimento da calibração</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Items by location */}
      <Accordion type="multiple" defaultValue={grouped.map(([id]) => id)}>

        {grouped.map(([localId, group]) => (
          <AccordionItem key={localId} value={localId} className="print:border-b">
            <AccordionTrigger className="text-base font-semibold">
              {group.localNome} ({group.items.length} itens)
            </AccordionTrigger>
            <AccordionContent>
              <div className="space-y-2">
                {group.items.map(item => (
                  <div key={item.id} className="border rounded-md p-3 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
                     <div className="space-y-0.5 min-w-0 flex-1">
                       <div className="font-mono font-semibold text-sm">{item.instrumentoCodigo}</div>
                       <div className="text-sm truncate">{item.instrumentoNome}</div>
                       <div className="text-xs text-muted-foreground">
                         {item.categoriaItem && <Badge variant="outline" className="mr-1 text-xs">{getCategoryLabel(item.categoriaItem)}</Badge>}
                         {item.tipoNome && `${item.tipoNome} · `}{item.faixa && `${item.faixa} `}{item.unidade}
                       </div>
                      <div className="flex items-center gap-2 flex-wrap mt-1">
                        <CalibrationBadge status={item.statusCalibracaoSnapshot as CalibrationStatus} />
                        <CalibrationExpirationText status={item.statusCalibracaoSnapshot as CalibrationStatus} date={calInfoById.get(item.id)?.dataVencimento} />
                      </div>
                      {item.resultado !== 'pendente' && (
                        <div className="mt-1">
                          <ResultBadge resultado={item.resultado} />
                          {item.acaoCorretiva !== 'nenhuma' && (
                            <span className="text-xs ml-2">
                              {item.acaoCorretiva === 'substituido' ? `→ Substituído por ${item.substitutoCodigo}` : '→ Retirado'}
                            </span>
                          )}
                          {item.observacaoAuditoria && <p className="text-xs text-muted-foreground mt-0.5">{item.observacaoAuditoria}</p>}
                        </div>
                      )}
                    </div>

                    {/* Print space for notes */}
                    <div className="hidden print:block w-48 border-b border-dashed border-gray-400 h-6" />

                    {/* Action buttons */}
                    {isEditable && item.resultado === 'pendente' && (
                      <div className="flex gap-1.5 shrink-0 print:hidden">
                        <Button size="sm" variant="outline" className="gap-1 text-green-700 border-green-300 hover:bg-green-50" onClick={() => handleQuickOk(item)}>
                          <Check className="w-3.5 h-3.5" /> OK
                        </Button>
                        <Button size="sm" variant="outline" className="gap-1" onClick={() => setActionDialog(item)}>
                          <AlertTriangle className="w-3.5 h-3.5" /> Divergência
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>

      {/* Divergence Dialog */}
      {actionDialog && (
        <DivergenceDialog
          item={actionDialog}
          user={user}
          onClose={() => { setActionDialog(null); refreshItems(); }}
        />
      )}

      {/* Conclude Dialog */}
      <AlertDialog open={concludeDialogOpen} onOpenChange={setConcludeDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Concluir auditoria?</AlertDialogTitle>
            <AlertDialogDescription>
              {stats.pending > 0
                ? `Existem ${stats.pending} item(ns) pendente(s). A auditoria será marcada como "concluída com pendências".`
                : 'Todos os itens foram verificados. A auditoria será marcada como concluída.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleConclude}>Concluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// ============= DIVERGENCE DIALOG =============

function DivergenceDialog({ item, user, onClose }: {
  item: AuditItem;
  user: { id: string; nome: string };
  onClose: () => void;
}) {
  const [resultado, setResultado] = useState<AuditItemResult>('ressalva');
  const [observacao, setObservacao] = useState('');
  const [operador, setOperador] = useState('');
  const [acao, setAcao] = useState<AuditCorrectiveAction>('nenhuma');
  const [substitutoCodigo, setSubstitutoCodigo] = useState('');
  const [destino, setDestino] = useState<ExitDestination>('disponivel');
  const [searchTerm, setSearchTerm] = useState('');

  const availableInstruments = useMemo(() => {
    return getInstruments().filter(i =>
      i.status === 'disponivel' && !i.deletado && !i.oculto
    );
  }, []);

  const filteredInstruments = useMemo(() => {
    if (!searchTerm) return availableInstruments.slice(0, 10);
    const lower = searchTerm.toLowerCase();
    return availableInstruments.filter(i =>
      i.tag.toLowerCase().includes(lower) || i.nome.toLowerCase().includes(lower)
    ).slice(0, 10);
  }, [availableInstruments, searchTerm]);

  const handleSubmit = () => {
    const result = registerAuditResult({
      itemId: item.id,
      resultado,
      observacao,
      operadorDigitado: operador,
      acaoCorretiva: acao,
      substitutoCodigo: acao === 'substituido' ? substitutoCodigo : undefined,
      destinoInstrumentoSai: (acao === 'substituido' || acao === 'retirado_sem_reposicao') ? destino : undefined,
      userId: user.id,
      userName: user.nome,
    });
    if (result.success) {
      toast({ title: result.message });
      onClose();
    } else {
      toast({ title: result.message, variant: 'destructive' });
    }
  };

  return (
    <Dialog open onOpenChange={() => onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Registrar Divergência — {item.instrumentoCodigo}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Resultado</Label>
            <Select value={resultado} onValueChange={(v) => setResultado(v as AuditItemResult)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ressalva">Ressalva</SelectItem>
                <SelectItem value="nao_encontrado">Não encontrado</SelectItem>
                <SelectItem value="sem_condicao">Sem condição de uso</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Motivo / Observação *</Label>
            <Textarea value={observacao} onChange={e => setObservacao(e.target.value)} rows={2} />
          </div>

          <div className="space-y-2">
            <Label>Operador (nome) *</Label>
            <Input value={operador} onChange={e => setOperador(e.target.value)} placeholder="Nome do operador responsável" />
          </div>

          <div className="space-y-2">
            <Label>Ação Corretiva</Label>
            <Select value={acao} onValueChange={(v) => setAcao(v as AuditCorrectiveAction)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="nenhuma">Nenhuma</SelectItem>
                <SelectItem value="substituido">Substituir por outro instrumento</SelectItem>
                <SelectItem value="retirado_sem_reposicao">Retirar e deixar vazio</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {(acao === 'substituido' || acao === 'retirado_sem_reposicao') && (
            <div className="space-y-2">
              <Label>Destino do instrumento que sai</Label>
              <Select value={destino} onValueChange={(v) => setDestino(v as ExitDestination)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="disponivel">Disponível</SelectItem>
                  <SelectItem value="calibracao">Calibração</SelectItem>
                  <SelectItem value="manutencao">Manutenção</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          {acao === 'substituido' && (
            <div className="space-y-2">
              <Label>Instrumento substituto</Label>
              <Input
                value={substitutoCodigo}
                onChange={e => { setSubstitutoCodigo(e.target.value); setSearchTerm(e.target.value); }}
                placeholder="Código do instrumento"
              />
              {searchTerm && filteredInstruments.length > 0 && (
                <div className="border rounded-md max-h-32 overflow-y-auto">
                  {filteredInstruments.map(i => (
                    <button
                      key={i.id}
                      className="w-full text-left px-3 py-1.5 hover:bg-muted text-sm"
                      onClick={() => { setSubstitutoCodigo(i.tag); setSearchTerm(''); }}
                    >
                      <span className="font-mono">{i.tag}</span> — {i.nome}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={handleSubmit}>Registrar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ============= HELPERS =============

function getCategoryLabel(cat?: string): string {
  switch (cat) {
    case 'balanca': return 'Balança';
    case 'amperimetro': return 'Amperímetro';
    case 'instrumento':
    default: return 'Instrumento';
  }
}

// ============= HELPER BADGES =============

function ResultBadge({ resultado }: { resultado: AuditItemResult }) {
  const config: Record<AuditItemResult, { label: string; className: string }> = {
    pendente: { label: 'Pendente', className: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300' },
    ok: { label: 'OK', className: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400' },
    ressalva: { label: 'Ressalva', className: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400' },
    nao_encontrado: { label: 'Não encontrado', className: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400' },
    sem_condicao: { label: 'Sem condição', className: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400' },
  };
  const c = config[resultado];
  return <Badge variant="outline" className={c.className}>{c.label}</Badge>;
}

function CalibrationExpirationText({ status, date }: { status: CalibrationStatus; date?: string }) {
  const colorMap: Record<CalibrationStatus, string> = {
    valida: 'text-green-600 dark:text-green-400',
    vence_em_breve: 'text-yellow-600 dark:text-yellow-400',
    vencida: 'text-red-600 dark:text-red-400',
    nao_conforme: 'text-red-600 dark:text-red-400',
    sem_calibracao: 'text-gray-500 dark:text-gray-400',
  };
  const label = date ? format(new Date(date), 'dd/MM/yyyy', { locale: ptBR }) : '—';
  return (
    <span className={`text-xs font-medium ${colorMap[status]}`}>
      Venc.: {label}
    </span>
  );
}



function CalibrationBadge({ status }: { status: CalibrationStatus }) {
  const c = CALIBRATION_STATUS_CONFIG[status];
  if (!c) return null;
  return <Badge variant="outline" className={`text-xs ${c.className}`}>{c.icon} {c.label}</Badge>;
}
