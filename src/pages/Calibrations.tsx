import { useState, useMemo, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import {
  getInstruments, 
  getCalibrations, 
  addCalibration, 
  updateCalibration,
  deleteCalibration,
  generateId, 
  addLog,
  getInstrumentById,
  getInstrumentTypeById
} from '@/lib/storage';
import { markBackupOutdated } from '@/lib/backupStatus';
import { applyPostCalibrationUpdate, LAB_LIVRE_NOME } from '@/lib/postCalibration';
import { calculateConformity, CALIBRATION_STATUS_CONFIG, getCalibrationStatus, calculateExpirationDate, isMesaInspecao, parseFaixaNumeric, calculateCriterioMesa, evaluateCriterioMesa, buildCriterioMesaSnapshot, getCriterioMesaForDisplay } from '@/lib/calibration';
import { getConfig } from '@/lib/storage';
import type { Instrument, Calibration, CalibrationResult } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { toast } from 'sonner';
import { Plus, Pencil, Trash2, Calendar as CalendarIcon, CheckCircle2, XCircle, AlertTriangle, AlertCircle, Upload, Eye, Search, Download, Ruler } from 'lucide-react';
import * as XLSX from 'xlsx';
import { format, parseISO, differenceInDays } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import ImportCalibrationsDialog from '@/components/calibrations/ImportCalibrationsDialog';
import InstrumentAutocomplete from '@/components/calibrations/InstrumentAutocomplete';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export default function CalibrationsPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [calibrations, setCalibrations] = useState<Calibration[]>(getCalibrations());
  const [instruments] = useState<Instrument[]>(getInstruments());
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false);
  const [editingCalibration, setEditingCalibration] = useState<Calibration | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [calibrationToDelete, setCalibrationToDelete] = useState<Calibration | null>(null);

  // Filters
  const [filterInstrumento, setFilterInstrumento] = useState<string>('all');
  const [filterResultado, setFilterResultado] = useState<string>('all');
  const [filterVencimento, setFilterVencimento] = useState<string>('all');
  const [filterDataCalibracao, setFilterDataCalibracao] = useState<Date | undefined>(undefined);
  const [searchTerm, setSearchTerm] = useState('');

  // Form state - sem dataVencimento e sem EMA (serão obtidos do tipo)
  const [formData, setFormData] = useState({
    instrumentoId: '',
    laboratorio: '',
    numeroCertificado: '',
    dataCalibracao: undefined as Date | undefined,
    erro: '',
    incerteza: '',
    observacoes: '',
    custo: '',
  });

  // Tipo do instrumento selecionado (periodicidade + EMA)
  const selectedInstrumentType = useMemo(() => {
    if (!formData.instrumentoId) return null;
    const instrument = getInstrumentById(formData.instrumentoId);
    if (!instrument?.tipoInstrumentoId) return null;
    return getInstrumentTypeById(instrument.tipoInstrumentoId) || null;
  }, [formData.instrumentoId]);

  const selectedInstrumentPeriodicity = selectedInstrumentType?.periodicidadeCalibracaoMeses || null;
  const selectedInstrumentEMA = selectedInstrumentType?.erroMaximoAdmissivel ?? null;

  // Data de vencimento calculada (último dia do mês após período)
  const calculatedVencimento = useMemo(() => {
    if (!formData.dataCalibracao || !selectedInstrumentPeriodicity) return null;
    return calculateExpirationDate(formData.dataCalibracao, selectedInstrumentPeriodicity);
  }, [formData.dataCalibracao, selectedInstrumentPeriodicity]);

  // Cálculo automático de conformidade usando EMA do tipo
  const conformidadeCalculada = useMemo(() => {
    const erro = parseFloat(formData.erro);
    const incerteza = parseFloat(formData.incerteza);
    const ema = selectedInstrumentEMA;
    
    if (isNaN(erro) || isNaN(incerteza) || ema == null || ema <= 0) {
      return null;
    }
    
    return calculateConformity(erro, incerteza, ema);
  }, [formData.erro, formData.incerteza, selectedInstrumentEMA]);

  const canEdit = user?.perfil === 'admin' || user?.perfil === 'operador';

  // Calibrações com dias para vencer
  const calibrationsWithDays = useMemo(() => {
    const today = new Date();
    return calibrations.map(cal => {
      const vencimento = cal.dataVencimento || cal.proximaCalibracao;
      let diasParaVencer: number | null = null;
      if (vencimento) {
        diasParaVencer = differenceInDays(parseISO(vencimento), today);
      }
      return { ...cal, diasParaVencer };
    });
  }, [calibrations]);

  const filteredCalibrations = useMemo(() => {
    return calibrationsWithDays
      .filter(calibration => {
        const matchInstrumento = filterInstrumento === 'all' || calibration.instrumentoId === filterInstrumento;
        const matchResultado = filterResultado === 'all' || calibration.resultado === filterResultado;
        
        // Filtro de vencimento
        let matchVencimento = true;
        if (filterVencimento !== 'all' && calibration.diasParaVencer !== null) {
          switch (filterVencimento) {
            case 'vencidas':
              matchVencimento = calibration.diasParaVencer < 0;
              break;
            case '30dias':
              matchVencimento = calibration.diasParaVencer >= 0 && calibration.diasParaVencer <= 30;
              break;
            case '60dias':
              matchVencimento = calibration.diasParaVencer >= 0 && calibration.diasParaVencer <= 60;
              break;
            case 'emdia':
              matchVencimento = calibration.diasParaVencer > 60;
              break;
          }
        }
        
        const instrument = getInstrumentById(calibration.instrumentoId);
        // Filtro por data da calibração
        let matchDataCalibracao = true;
        if (filterDataCalibracao) {
          try {
            const calDate = parseISO(calibration.dataCalibracao);
            matchDataCalibracao = calDate.getFullYear() === filterDataCalibracao.getFullYear() &&
              calDate.getMonth() === filterDataCalibracao.getMonth() &&
              calDate.getDate() === filterDataCalibracao.getDate();
          } catch {
            matchDataCalibracao = false;
          }
        }

        const matchSearch = !searchTerm || 
          (instrument?.tag.toLowerCase().includes(searchTerm.toLowerCase())) ||
          (instrument?.nome.toLowerCase().includes(searchTerm.toLowerCase())) ||
          calibration.laboratorio.toLowerCase().includes(searchTerm.toLowerCase()) ||
          (calibration.numeroCertificado?.toLowerCase().includes(searchTerm.toLowerCase()));
        
        return matchInstrumento && matchResultado && matchVencimento && matchDataCalibracao && matchSearch;
      })
      .sort((a, b) => new Date(b.dataCalibracao).getTime() - new Date(a.dataCalibracao).getTime());
  }, [calibrationsWithDays, filterInstrumento, filterResultado, filterVencimento, filterDataCalibracao, searchTerm]);

  const refreshCalibrations = () => {
    setCalibrations(getCalibrations());
  };

  const resetForm = () => {
    setFormData({
      instrumentoId: '',
      laboratorio: '',
      numeroCertificado: '',
      dataCalibracao: undefined,
      erro: '',
      incerteza: '',
      observacoes: '',
      custo: '',
    });
  };

  const openCreateDialog = () => {
    setEditingCalibration(null);
    resetForm();
    setIsDialogOpen(true);
  };

  const openEditDialog = (calibration: Calibration) => {
    setEditingCalibration(calibration);
    setFormData({
      instrumentoId: calibration.instrumentoId,
      laboratorio: calibration.laboratorio,
      numeroCertificado: calibration.numeroCertificado || '',
      dataCalibracao: calibration.dataCalibracao ? parseISO(calibration.dataCalibracao) : undefined,
      erro: calibration.erro?.toString() || '',
      incerteza: calibration.incerteza?.toString() || '',
      observacoes: calibration.observacoes || '',
      custo: calibration.custo?.toString() || '',
    });
    setIsDialogOpen(true);
  };

  const handleSubmit = () => {
    // Validações
    if (!formData.instrumentoId) {
      toast.error('Selecione um instrumento');
      return;
    }
    if (!formData.laboratorio.trim()) {
      toast.error('Laboratório é obrigatório');
      return;
    }
    if (!formData.dataCalibracao) {
      toast.error('Data da calibração é obrigatória');
      return;
    }
    
    // Verificar se instrumento tem tipo com periodicidade
    const instrument = getInstrumentById(formData.instrumentoId);
    if (!instrument?.tipoInstrumentoId) {
      toast.error('Instrumento não possui tipo definido. Configure o tipo do instrumento primeiro.');
      return;
    }
    
    const tipo = getInstrumentTypeById(instrument.tipoInstrumentoId);
    if (!tipo || !tipo.periodicidadeCalibracaoMeses) {
      toast.error('Tipo de instrumento sem periodicidade definida. Configure a periodicidade em Tipos de Instrumento.');
      return;
    }

    // Calcular data de vencimento automaticamente (último dia do mês)
    const dataVencimento = calculateExpirationDate(formData.dataCalibracao, tipo.periodicidadeCalibracaoMeses);

    const erro = parseFloat(formData.erro);
    const incerteza = parseFloat(formData.incerteza);
    
    // Obter EMA do tipo do instrumento
    const ema = tipo.erroMaximoAdmissivel;
    if (ema == null || ema <= 0) {
      toast.error('O tipo do instrumento não possui EMA configurado. Configure o EMA em Tipos de Instrumento.');
      return;
    }

    // Calcular resultado
    let resultado: CalibrationResult = 'conforme';
    if (!isNaN(erro) && !isNaN(incerteza)) {
      resultado = calculateConformity(erro, incerteza, ema);
    }

    const now = new Date().toISOString();

    // Snapshot do Critério da Mesa (apenas Mesas de Inspeção)
    const criterioSnapshot = buildCriterioMesaSnapshot({
      erro: isNaN(erro) ? null : erro,
      incerteza: isNaN(incerteza) ? null : incerteza,
      instrumentType: tipo,
      faixa: instrument.faixa,
    });

    if (editingCalibration) {
      // Editar - NÃO permite editar vencimento
      updateCalibration(editingCalibration.id, {
        instrumentoId: formData.instrumentoId,
        laboratorio: formData.laboratorio.trim(),
        numeroCertificado: formData.numeroCertificado.trim() || undefined,
        dataCalibracao: formData.dataCalibracao.toISOString(),
        dataVencimento: dataVencimento.toISOString(), // Recalculado
        erro: isNaN(erro) ? undefined : erro,
        incerteza: isNaN(incerteza) ? undefined : incerteza,
        ema,
        resultado,
        observacoes: formData.observacoes.trim() || undefined,
        custo: formData.custo ? parseFloat(formData.custo) : undefined,
        criterioMesa: criterioSnapshot?.criterioMesa,
        limiteCriterioMesa: criterioSnapshot?.limiteCriterioMesa,
        criterioMesaConforme: criterioSnapshot?.criterioMesaConforme,
      });
      addLog('calibracao_editada', `Calibração do instrumento "${instrument?.tag}" editada`, user?.nome || '', user?.id || '', formData.instrumentoId);
      markBackupOutdated();
      toast.success('Calibração atualizada com sucesso!');
    } else {
      // Criar
      const newCalibration: Calibration = {
        id: generateId(),
        instrumentoId: formData.instrumentoId,
        laboratorio: formData.laboratorio.trim(),
        numeroCertificado: formData.numeroCertificado.trim() || undefined,
        dataCalibracao: formData.dataCalibracao.toISOString(),
        dataVencimento: dataVencimento.toISOString(),
        erro: isNaN(erro) ? undefined : erro,
        incerteza: isNaN(incerteza) ? undefined : incerteza,
        ema,
        resultado,
        observacoes: formData.observacoes.trim() || undefined,
        custo: formData.custo ? parseFloat(formData.custo) : undefined,
        usuarioId: user?.id || '',
        dataCriacao: now,
        ...(criterioSnapshot ? {
          criterioMesa: criterioSnapshot.criterioMesa,
          limiteCriterioMesa: criterioSnapshot.limiteCriterioMesa,
          criterioMesaConforme: criterioSnapshot.criterioMesaConforme,
        } : {}),
      };
      addCalibration(newCalibration);
      addLog('calibracao_registrada', `Calibração do instrumento "${instrument?.tag}" registrada - Vencimento: ${format(dataVencimento, 'dd/MM/yyyy')} - Resultado: ${resultado === 'conforme' ? 'Conforme' : 'Não conforme'}`, user?.nome || '', user?.id || '', formData.instrumentoId);
      const posCal = applyPostCalibrationUpdate(formData.instrumentoId, { id: user?.id, nome: user?.nome });
      markBackupOutdated();
      toast.success('Calibração registrada com sucesso!');
      if (posCal.changed) {
        toast.info(
          posCal.localAlterado
            ? `Status atualizado para Disponível e local definido como ${LAB_LIVRE_NOME}.`
            : 'Status atualizado para Disponível.'
        );
      }
    }

    setIsDialogOpen(false);
    refreshCalibrations();
  };

  const handleDelete = () => {
    if (!calibrationToDelete) return;
    
    const instrument = getInstrumentById(calibrationToDelete.instrumentoId);
    deleteCalibration(calibrationToDelete.id);
    addLog('calibracao_deletada', `Calibração do instrumento "${instrument?.tag}" removida`, user?.nome || '', user?.id || '', calibrationToDelete.instrumentoId);
    markBackupOutdated();
    toast.success('Calibração removida com sucesso!');
    setDeleteDialogOpen(false);
    setCalibrationToDelete(null);
    refreshCalibrations();
  };

  const getResultBadge = (resultado: CalibrationResult) => {
    if (resultado === 'conforme') {
      return (
        <Badge className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400">
          <CheckCircle2 className="w-3 h-3 mr-1" />
          Conforme
        </Badge>
      );
    }
    return (
      <Badge className="bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400">
        <XCircle className="w-3 h-3 mr-1" />
        Não conforme
      </Badge>
    );
  };

  const getStatusBadge = (calibration: Calibration) => {
    const instrument = getInstrumentById(calibration.instrumentoId);
    if (!instrument) return null;
    
    const status = getCalibrationStatus(instrument.id);
    const config = CALIBRATION_STATUS_CONFIG[status];
    
    return (
      <Badge className={config.className}>
        {config.icon} {config.label}
      </Badge>
    );
  };

  const getDaysText = (dias: number | null) => {
    if (dias === null) return '-';
    if (dias < 0) {
      return <span className="text-red-600 font-medium">Vencida há {Math.abs(dias)} dias</span>;
    }
    if (dias === 0) {
      return <span className="text-red-600 font-medium">Vence hoje</span>;
    }
    if (dias <= 30) {
      return <span className="text-yellow-600 font-medium">{dias} dias</span>;
    }
    return <span className="text-muted-foreground">{dias} dias</span>;
  };

  const formatDate = (dateString: string) => {
    try {
      return format(parseISO(dateString), 'dd/MM/yyyy', { locale: ptBR });
    } catch {
      return '-';
    }
  };

  // Verificar se instrumento selecionado pode receber calibração
  const canSubmitCalibration = useMemo(() => {
    if (!formData.instrumentoId) return false;
    const instrument = getInstrumentById(formData.instrumentoId);
    if (!instrument?.tipoInstrumentoId) return false;
    const tipo = getInstrumentTypeById(instrument.tipoInstrumentoId);
    return !!tipo?.periodicidadeCalibracaoMeses;
  }, [formData.instrumentoId]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Calibrações</h1>
          <p className="text-muted-foreground">Gerencie as calibrações dos instrumentos</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button variant="outline" onClick={() => {
            const rows: Record<string, unknown>[] = [];
            instruments.forEach(inst => {
              const tipo = inst.tipoInstrumentoId ? getInstrumentTypeById(inst.tipoInstrumentoId) : null;
              if (!isMesaInspecao(tipo)) return;
              const cals = calibrations
                .filter(c => c.instrumentoId === inst.id)
                .sort((a, b) => new Date(b.dataCalibracao).getTime() - new Date(a.dataCalibracao).getTime());
              const last = cals[0];
              const cm = last ? getCriterioMesaForDisplay({ calibration: last, instrumentType: tipo, faixa: inst.faixa }) : null;
              rows.push({
                'Código': inst.tag,
                'Descrição': inst.nome,
                'Faixa': inst.faixa || '-',
                'Última Calibração': last ? format(parseISO(last.dataCalibracao), 'dd/MM/yyyy') : '-',
                'Erro': last?.erro ?? '-',
                'Incerteza': last?.incerteza ?? '-',
                'Critério Mesa (mm/m)': cm ? Number(cm.criterio.toFixed(4)) : '-',
                'Limite (mm/m)': cm ? cm.limite : '-',
                'Resultado': cm ? (cm.conforme ? 'Conforme' : 'Acima do Limite') : 'Sem dados',
              });
            });
            if (rows.length === 0) {
              toast.error('Nenhuma Mesa de Inspeção encontrada');
              return;
            }
            const ws = XLSX.utils.json_to_sheet(rows);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, 'Mesas de Inspecao');
            XLSX.writeFile(wb, `mesas_inspecao_${format(new Date(), 'yyyyMMdd_HHmm')}.xlsx`);
            toast.success(`Relatório exportado: ${rows.length} mesa(s)`);
          }}>
            <Ruler className="w-4 h-4 mr-2" />
            Relatório Mesas
          </Button>
          {canEdit && (
            <>
              <Button variant="outline" onClick={() => setIsImportDialogOpen(true)}>
                <Upload className="w-4 h-4 mr-2" />
                Importar
              </Button>
              <Button onClick={openCreateDialog}>
                <Plus className="w-4 h-4 mr-2" />
                Nova Calibração
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="card-industrial p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div>
            <Label className="text-xs text-muted-foreground">Buscar</Label>
            <Input
              placeholder="Código, laboratório ou certificado..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Data da Calibração</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={cn(
                    "w-full justify-start text-left font-normal",
                    !filterDataCalibracao && "text-muted-foreground"
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {filterDataCalibracao ? format(filterDataCalibracao, "dd/MM/yyyy", { locale: ptBR }) : "Todas as datas"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={filterDataCalibracao}
                  onSelect={setFilterDataCalibracao}
                  initialFocus
                  className={cn("p-3 pointer-events-auto")}
                />
                {filterDataCalibracao && (
                  <div className="p-2 border-t">
                    <Button variant="ghost" size="sm" className="w-full" onClick={() => setFilterDataCalibracao(undefined)}>
                      Limpar filtro
                    </Button>
                  </div>
                )}
              </PopoverContent>
            </Popover>
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Resultado</Label>
            <Select value={filterResultado} onValueChange={setFilterResultado}>
              <SelectTrigger>
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="conforme">Conforme</SelectItem>
                <SelectItem value="nao_conforme">Não conforme</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Vencimento</Label>
            <Select value={filterVencimento} onValueChange={setFilterVencimento}>
              <SelectTrigger>
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="vencidas">🔴 Vencidas</SelectItem>
                <SelectItem value="30dias">🟡 Vence em até 30 dias</SelectItem>
                <SelectItem value="60dias">🟠 Vence em até 60 dias</SelectItem>
                <SelectItem value="emdia">🟢 Em dia (+60 dias)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Instrumento</Label>
            <Select value={filterInstrumento} onValueChange={setFilterInstrumento}>
              <SelectTrigger>
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                {instruments.map(instrument => (
                  <SelectItem key={instrument.id} value={instrument.id}>
                    {instrument.tag} - {instrument.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* Summary banner when date filter is active */}
      {filterDataCalibracao && (
        <div className="card-industrial p-3">
          <div className="flex items-center gap-3 text-sm">
            <CalendarIcon className="w-4 h-4 text-primary" />
            <span className="font-medium">
              Calibrações em {format(filterDataCalibracao, "dd/MM/yyyy", { locale: ptBR })}:
            </span>
            <Badge variant="secondary">{filteredCalibrations.length} registros</Badge>
            {filteredCalibrations.length > 0 && (
              <>
                <Badge className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400">
                  {filteredCalibrations.filter(c => c.resultado === 'conforme').length} conformes
                </Badge>
                <Badge className="bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400">
                  {filteredCalibrations.filter(c => c.resultado === 'nao_conforme').length} não conformes
                </Badge>
              </>
            )}
          </div>
        </div>
      )}

      {/* Table */}
      <div className="card-industrial overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Código</TableHead>
              <TableHead>Descrição</TableHead>
              <TableHead>Data Calibração</TableHead>
              <TableHead>Data Vencimento</TableHead>
              <TableHead className="text-right">Erro</TableHead>
              <TableHead className="text-right">Incerteza</TableHead>
              <TableHead className="text-right">EMA</TableHead>
              <TableHead>Resultado</TableHead>
              <TableHead>Critério Mesa</TableHead>
              <TableHead>Dias p/ Vencer</TableHead>
              <TableHead className="text-right">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredCalibrations.length === 0 ? (
              <TableRow>
                <TableCell colSpan={11} className="text-center py-8 text-muted-foreground">
                  <CalendarIcon className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  Nenhuma calibração encontrada
                </TableCell>
              </TableRow>
            ) : (
              filteredCalibrations.map((calibration) => {
                const instrument = getInstrumentById(calibration.instrumentoId);
                // Normalize data - handle different key formats
                const normalizedEma = calibration.ema ?? (calibration as Record<string, unknown>)['EMA'] as number | undefined;
                const normalizedErro = calibration.erro;
                const normalizedIncerteza = calibration.incerteza;
                const normalizedDataVencimento = calibration.dataVencimento || calibration.proximaCalibracao || (calibration as Record<string, unknown>)['datavencimento'] as string | undefined;
                
                // Fallback calculation for resultado if missing
                let displayResultado = calibration.resultado;
                if (!displayResultado && normalizedErro != null && normalizedIncerteza != null && normalizedEma != null && normalizedEma > 0) {
                  displayResultado = calculateConformity(normalizedErro, normalizedIncerteza, normalizedEma);
                }
                
                return (
                  <TableRow key={calibration.id}>
                    <TableCell>
                      <span className="font-mono font-medium">{instrument?.tag || '-'}</span>
                    </TableCell>
                    <TableCell>
                      <span className="text-sm text-muted-foreground">{instrument?.nome || '-'}</span>
                    </TableCell>
                    <TableCell>{formatDate(calibration.dataCalibracao)}</TableCell>
                    <TableCell>{normalizedDataVencimento ? formatDate(normalizedDataVencimento) : '-'}</TableCell>
                    <TableCell className="text-right font-mono text-sm">
                      {normalizedErro != null ? normalizedErro : '-'}
                    </TableCell>
                    <TableCell className="text-right font-mono text-sm">
                      {normalizedIncerteza != null ? normalizedIncerteza : '-'}
                    </TableCell>
                    <TableCell className="text-right font-mono text-sm">
                      {normalizedEma != null ? normalizedEma : '-'}
                    </TableCell>
                    <TableCell>{displayResultado ? getResultBadge(displayResultado) : '-'}</TableCell>
                    <TableCell>
                      {(() => {
                        const tipo = instrument?.tipoInstrumentoId ? getInstrumentTypeById(instrument.tipoInstrumentoId) : null;
                        const cm = getCriterioMesaForDisplay({
                          calibration: { ...calibration, erro: normalizedErro, incerteza: normalizedIncerteza },
                          instrumentType: tipo,
                          faixa: instrument?.faixa,
                        });
                        if (!cm) return <span className="text-muted-foreground">—</span>;
                        const title = `${cm.criterio.toFixed(4)} mm/m (limite ${cm.limite}${cm.historico ? ' • histórico' : ''})`;
                        return cm.conforme ? (
                          <Badge className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400" title={title}>
                            ✓ Conforme
                          </Badge>
                        ) : (
                          <Badge className="bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400" title={title}>
                            ⚠ Acima
                          </Badge>
                        );
                      })()}
                    </TableCell>
                    <TableCell>{getDaysText(calibration.diasParaVencer)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => navigate(`/calibracoes/${calibration.id}`)}
                          title="Ver detalhes"
                        >
                          <Eye className="w-4 h-4" />
                        </Button>
                        {canEdit && (
                          <>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openEditDialog(calibration)}
                              title="Editar"
                            >
                              <Pencil className="w-4 h-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setCalibrationToDelete(calibration);
                                setDeleteDialogOpen(true);
                              }}
                              title="Excluir"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Create/Edit Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingCalibration ? 'Editar Calibração' : 'Nova Calibração'}
            </DialogTitle>
            <DialogDescription>
              {editingCalibration 
                ? 'Atualize as informações da calibração. O vencimento será recalculado automaticamente.'
                : 'Registre uma nova calibração. A data de vencimento será calculada automaticamente com base na periodicidade do tipo do instrumento.'
              }
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 max-h-[60vh] overflow-y-auto">
            {/* Instrumento - Autocomplete */}
            <div>
              <InstrumentAutocomplete
                instruments={instruments}
                selectedId={formData.instrumentoId}
                onSelect={(id) => setFormData(prev => ({ ...prev, instrumentoId: id }))}
              />
              
              {/* Aviso se instrumento sem tipo/periodicidade */}
              {formData.instrumentoId && !canSubmitCalibration && (
                <Alert variant="destructive" className="mt-2">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>
                    Este instrumento não possui tipo com periodicidade definida. Configure o tipo do instrumento primeiro.
                  </AlertDescription>
                </Alert>
              )}
              
              {/* Info da periodicidade */}
              {formData.instrumentoId && selectedInstrumentPeriodicity && (
                <p className="text-xs text-muted-foreground mt-1">
                  Periodicidade: <span className="font-medium text-primary">{selectedInstrumentPeriodicity} meses</span>
                </p>
              )}
            </div>

            {/* Laboratório e Certificado */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="laboratorio">Laboratório *</Label>
                <Input
                  id="laboratorio"
                  value={formData.laboratorio}
                  onChange={(e) => setFormData(prev => ({ ...prev, laboratorio: e.target.value }))}
                  placeholder="Ex: INMETRO"
                />
              </div>
              <div>
                <Label htmlFor="numeroCertificado">Nº Certificado</Label>
                <Input
                  id="numeroCertificado"
                  value={formData.numeroCertificado}
                  onChange={(e) => setFormData(prev => ({ ...prev, numeroCertificado: e.target.value }))}
                  placeholder="Ex: CAL-2024-001"
                  className="font-mono"
                />
              </div>
            </div>

            {/* Data da Calibração e Vencimento Calculado */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Data da Calibração *</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        "w-full justify-start text-left font-normal",
                        !formData.dataCalibracao && "text-muted-foreground"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {formData.dataCalibracao 
                        ? format(formData.dataCalibracao, "dd/MM/yyyy", { locale: ptBR })
                        : "Selecione..."
                      }
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={formData.dataCalibracao}
                      onSelect={(date) => setFormData(prev => ({ ...prev, dataCalibracao: date }))}
                      initialFocus
                      className={cn("p-3 pointer-events-auto")}
                    />
                  </PopoverContent>
                </Popover>
              </div>
              <div>
                <Label>Vencimento (automático)</Label>
                <div className={cn(
                  "h-10 px-3 py-2 rounded-md border bg-muted text-sm flex items-center",
                  calculatedVencimento ? "text-foreground font-medium" : "text-muted-foreground"
                )}>
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {calculatedVencimento 
                    ? format(calculatedVencimento, "dd/MM/yyyy", { locale: ptBR })
                    : "Calculado automaticamente"
                  }
                </div>
                {calculatedVencimento && selectedInstrumentPeriodicity && (
                  <p className="text-xs text-muted-foreground mt-1">
                    +{selectedInstrumentPeriodicity} meses a partir da calibração
                  </p>
                )}
              </div>
            </div>

            {/* Dados Metrológicos */}
            <div className="border rounded-lg p-4 space-y-4">
              <h4 className="font-medium flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                Dados Metrológicos
              </h4>
              <p className="text-xs text-muted-foreground">
                Cálculo automático: |Erro| + Incerteza ≤ EMA (obtido do tipo do instrumento)
              </p>
              
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label htmlFor="erro">Erro</Label>
                  <Input
                    id="erro"
                    type="number"
                    step="0.001"
                    value={formData.erro}
                    onChange={(e) => setFormData(prev => ({ ...prev, erro: e.target.value }))}
                    placeholder="0.000"
                    className="font-mono"
                  />
                </div>
                <div>
                  <Label htmlFor="incerteza">Incerteza</Label>
                  <Input
                    id="incerteza"
                    type="number"
                    step="0.001"
                    value={formData.incerteza}
                    onChange={(e) => setFormData(prev => ({ ...prev, incerteza: e.target.value }))}
                    placeholder="0.000"
                    className="font-mono"
                  />
                </div>
                <div>
                  <Label>EMA (do tipo)</Label>
                  <div className="h-10 flex items-center px-3 rounded-md border border-input bg-muted font-mono text-sm">
                    {selectedInstrumentEMA != null ? selectedInstrumentEMA : '—'}
                  </div>
                  {selectedInstrumentEMA == null && formData.instrumentoId && (
                    <p className="text-xs text-destructive mt-1">Tipo sem EMA configurado</p>
                  )}
                </div>
              </div>

              {/* Resultado calculado */}
              {conformidadeCalculada && (
                <div className="flex items-center gap-2 pt-2 border-t">
                  <span className="text-sm">Resultado calculado:</span>
                  {conformidadeCalculada === 'conforme' ? (
                    <Badge className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400">
                      <CheckCircle2 className="w-3 h-3 mr-1" />
                      Conforme
                    </Badge>
                  ) : (
                    <Badge className="bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400">
                      <XCircle className="w-3 h-3 mr-1" />
                      Não conforme
                    </Badge>
                  )}
                </div>
              )}
            </div>

            {/* Custo e Observações */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="custo">Custo (R$)</Label>
                <Input
                  id="custo"
                  type="number"
                  step="0.01"
                  value={formData.custo}
                  onChange={(e) => setFormData(prev => ({ ...prev, custo: e.target.value }))}
                  placeholder="0.00"
                />
              </div>
              <div>
                <Label htmlFor="observacoes">Observações</Label>
                <Textarea
                  id="observacoes"
                  value={formData.observacoes}
                  onChange={(e) => setFormData(prev => ({ ...prev, observacoes: e.target.value }))}
                  placeholder="Observações..."
                  rows={2}
                />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSubmit} disabled={!canSubmitCalibration}>
              {editingCalibration ? 'Salvar' : 'Registrar Calibração'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar Exclusão</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja remover esta calibração? Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Import Dialog */}
      <ImportCalibrationsDialog
        open={isImportDialogOpen}
        onOpenChange={setIsImportDialogOpen}
        onSuccess={refreshCalibrations}
      />
    </div>
  );
}