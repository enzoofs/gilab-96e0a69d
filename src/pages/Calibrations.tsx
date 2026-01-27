import { useState, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { 
  getInstruments, 
  getCalibrations, 
  addCalibration, 
  updateCalibration,
  deleteCalibration,
  generateId, 
  addLog,
  getInstrumentById
} from '@/lib/storage';
import { markBackupOutdated } from '@/lib/backupStatus';
import { calculateConformity, CALIBRATION_STATUS_CONFIG, getCalibrationStatus } from '@/lib/calibration';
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
import { toast } from 'sonner';
import { Plus, Pencil, Trash2, Calendar as CalendarIcon, CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { cn } from '@/lib/utils';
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
  const { user } = useAuth();
  const [calibrations, setCalibrations] = useState<Calibration[]>(getCalibrations());
  const [instruments] = useState<Instrument[]>(getInstruments());
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingCalibration, setEditingCalibration] = useState<Calibration | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [calibrationToDelete, setCalibrationToDelete] = useState<Calibration | null>(null);

  // Filters
  const [filterInstrumento, setFilterInstrumento] = useState<string>('all');
  const [filterResultado, setFilterResultado] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Form state
  const [formData, setFormData] = useState({
    instrumentoId: '',
    laboratorio: '',
    numeroCertificado: '',
    dataCalibracao: undefined as Date | undefined,
    dataVencimento: undefined as Date | undefined,
    erro: '',
    incerteza: '',
    ema: '',
    observacoes: '',
    custo: '',
  });

  // Cálculo automático de conformidade
  const conformidadeCalculada = useMemo(() => {
    const erro = parseFloat(formData.erro);
    const incerteza = parseFloat(formData.incerteza);
    const ema = parseFloat(formData.ema);
    
    if (isNaN(erro) || isNaN(incerteza) || isNaN(ema) || ema <= 0) {
      return null;
    }
    
    return calculateConformity(erro, incerteza, ema);
  }, [formData.erro, formData.incerteza, formData.ema]);

  const canEdit = user?.perfil === 'admin' || user?.perfil === 'operador';

  const filteredCalibrations = useMemo(() => {
    return calibrations
      .filter(calibration => {
        const matchInstrumento = filterInstrumento === 'all' || calibration.instrumentoId === filterInstrumento;
        const matchResultado = filterResultado === 'all' || calibration.resultado === filterResultado;
        
        const instrument = getInstrumentById(calibration.instrumentoId);
        const matchSearch = !searchTerm || 
          (instrument?.tag.toLowerCase().includes(searchTerm.toLowerCase())) ||
          (instrument?.nome.toLowerCase().includes(searchTerm.toLowerCase())) ||
          calibration.laboratorio.toLowerCase().includes(searchTerm.toLowerCase()) ||
          (calibration.numeroCertificado?.toLowerCase().includes(searchTerm.toLowerCase()));
        
        return matchInstrumento && matchResultado && matchSearch;
      })
      .sort((a, b) => new Date(b.dataCalibracao).getTime() - new Date(a.dataCalibracao).getTime());
  }, [calibrations, filterInstrumento, filterResultado, searchTerm]);

  const refreshCalibrations = () => {
    setCalibrations(getCalibrations());
  };

  const resetForm = () => {
    setFormData({
      instrumentoId: '',
      laboratorio: '',
      numeroCertificado: '',
      dataCalibracao: undefined,
      dataVencimento: undefined,
      erro: '',
      incerteza: '',
      ema: '',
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
      dataVencimento: (calibration.dataVencimento || calibration.proximaCalibracao) 
        ? parseISO(calibration.dataVencimento || calibration.proximaCalibracao!) 
        : undefined,
      erro: calibration.erro?.toString() || '',
      incerteza: calibration.incerteza?.toString() || '',
      ema: calibration.ema?.toString() || '',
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
    if (!formData.dataVencimento) {
      toast.error('Data de vencimento é obrigatória');
      return;
    }
    if (formData.dataVencimento <= formData.dataCalibracao) {
      toast.error('Data de vencimento deve ser posterior à data da calibração');
      return;
    }

    const erro = parseFloat(formData.erro);
    const incerteza = parseFloat(formData.incerteza);
    const ema = parseFloat(formData.ema);

    // Se todos os dados metrológicos foram informados, validar
    if (formData.erro || formData.incerteza || formData.ema) {
      if (isNaN(ema) || ema <= 0) {
        toast.error('EMA (Erro Máximo Admissível) deve ser informado e maior que zero');
        return;
      }
    }

    // Calcular resultado
    let resultado: CalibrationResult = 'conforme';
    if (!isNaN(erro) && !isNaN(incerteza) && !isNaN(ema)) {
      resultado = calculateConformity(erro, incerteza, ema);
    }

    const now = new Date().toISOString();
    const instrument = getInstrumentById(formData.instrumentoId);

    if (editingCalibration) {
      // Editar
      updateCalibration(editingCalibration.id, {
        instrumentoId: formData.instrumentoId,
        laboratorio: formData.laboratorio.trim(),
        numeroCertificado: formData.numeroCertificado.trim() || undefined,
        dataCalibracao: formData.dataCalibracao.toISOString(),
        dataVencimento: formData.dataVencimento.toISOString(),
        erro: isNaN(erro) ? undefined : erro,
        incerteza: isNaN(incerteza) ? undefined : incerteza,
        ema: isNaN(ema) ? undefined : ema,
        resultado,
        observacoes: formData.observacoes.trim() || undefined,
        custo: formData.custo ? parseFloat(formData.custo) : undefined,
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
        dataVencimento: formData.dataVencimento.toISOString(),
        erro: isNaN(erro) ? undefined : erro,
        incerteza: isNaN(incerteza) ? undefined : incerteza,
        ema: isNaN(ema) ? undefined : ema,
        resultado,
        observacoes: formData.observacoes.trim() || undefined,
        custo: formData.custo ? parseFloat(formData.custo) : undefined,
        usuarioId: user?.id || '',
        dataCriacao: now,
      };
      addCalibration(newCalibration);
      addLog('calibracao_registrada', `Calibração do instrumento "${instrument?.tag}" registrada - Resultado: ${resultado === 'conforme' ? 'Conforme' : 'Não conforme'}`, user?.nome || '', user?.id || '', formData.instrumentoId);
      markBackupOutdated();
      toast.success('Calibração registrada com sucesso!');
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

  const formatDate = (dateString: string) => {
    try {
      return format(parseISO(dateString), 'dd/MM/yyyy', { locale: ptBR });
    } catch {
      return '-';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Calibrações</h1>
          <p className="text-muted-foreground">Gerencie as calibrações dos instrumentos</p>
        </div>
        <div className="flex gap-2">
          {canEdit && (
            <Button onClick={openCreateDialog}>
              <Plus className="w-4 h-4 mr-2" />
              Nova Calibração
            </Button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="card-industrial p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <Label className="text-xs text-muted-foreground">Buscar</Label>
            <Input
              placeholder="Código, laboratório ou certificado..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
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
        </div>
      </div>

      {/* Table */}
      <div className="card-industrial">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Instrumento</TableHead>
              <TableHead>Laboratório</TableHead>
              <TableHead>Certificado</TableHead>
              <TableHead>Data Calibração</TableHead>
              <TableHead>Vencimento</TableHead>
              <TableHead>Resultado</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredCalibrations.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                  <CalendarIcon className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  Nenhuma calibração encontrada
                </TableCell>
              </TableRow>
            ) : (
              filteredCalibrations.map((calibration) => {
                const instrument = getInstrumentById(calibration.instrumentoId);
                return (
                  <TableRow key={calibration.id}>
                    <TableCell>
                      <div>
                        <span className="font-mono font-medium">{instrument?.tag || '-'}</span>
                        <p className="text-xs text-muted-foreground">{instrument?.nome || '-'}</p>
                      </div>
                    </TableCell>
                    <TableCell>{calibration.laboratorio}</TableCell>
                    <TableCell className="font-mono text-sm">{calibration.numeroCertificado || '-'}</TableCell>
                    <TableCell>{formatDate(calibration.dataCalibracao)}</TableCell>
                    <TableCell>{formatDate(calibration.dataVencimento || calibration.proximaCalibracao || '')}</TableCell>
                    <TableCell>{getResultBadge(calibration.resultado)}</TableCell>
                    <TableCell>{getStatusBadge(calibration)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        {canEdit && (
                          <>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openEditDialog(calibration)}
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
                ? 'Atualize as informações da calibração'
                : 'Registre uma nova calibração de instrumento'
              }
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 max-h-[60vh] overflow-y-auto">
            {/* Instrumento */}
            <div>
              <Label htmlFor="instrumentoId">Instrumento *</Label>
              <Select
                value={formData.instrumentoId || "none"}
                onValueChange={(value) => setFormData(prev => ({ ...prev, instrumentoId: value === "none" ? "" : value }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o instrumento..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Selecione...</SelectItem>
                  {instruments.map(instrument => (
                    <SelectItem key={instrument.id} value={instrument.id}>
                      {instrument.tag} - {instrument.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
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

            {/* Datas */}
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
                <Label>Data de Vencimento *</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        "w-full justify-start text-left font-normal",
                        !formData.dataVencimento && "text-muted-foreground"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {formData.dataVencimento 
                        ? format(formData.dataVencimento, "dd/MM/yyyy", { locale: ptBR })
                        : "Selecione..."
                      }
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={formData.dataVencimento}
                      onSelect={(date) => setFormData(prev => ({ ...prev, dataVencimento: date }))}
                      initialFocus
                      className={cn("p-3 pointer-events-auto")}
                    />
                  </PopoverContent>
                </Popover>
              </div>
            </div>

            {/* Dados Metrológicos */}
            <div className="border rounded-lg p-4 space-y-4">
              <h4 className="font-medium flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                Dados Metrológicos
              </h4>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <Label htmlFor="erro">Erro</Label>
                  <Input
                    id="erro"
                    type="number"
                    step="any"
                    value={formData.erro}
                    onChange={(e) => setFormData(prev => ({ ...prev, erro: e.target.value }))}
                    placeholder="Ex: 0.02"
                  />
                </div>
                <div>
                  <Label htmlFor="incerteza">Incerteza</Label>
                  <Input
                    id="incerteza"
                    type="number"
                    step="any"
                    min="0"
                    value={formData.incerteza}
                    onChange={(e) => setFormData(prev => ({ ...prev, incerteza: e.target.value }))}
                    placeholder="Ex: 0.01"
                  />
                </div>
                <div>
                  <Label htmlFor="ema">EMA</Label>
                  <Input
                    id="ema"
                    type="number"
                    step="any"
                    min="0"
                    value={formData.ema}
                    onChange={(e) => setFormData(prev => ({ ...prev, ema: e.target.value }))}
                    placeholder="Ex: 0.05"
                  />
                </div>
              </div>
              
              {/* Resultado automático */}
              {conformidadeCalculada && (
                <div className={cn(
                  "p-3 rounded-lg flex items-center gap-2",
                  conformidadeCalculada === 'conforme' 
                    ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400"
                    : "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400"
                )}>
                  {conformidadeCalculada === 'conforme' ? (
                    <>
                      <CheckCircle2 className="w-5 h-5" />
                      <div>
                        <p className="font-medium">✅ Conforme</p>
                        <p className="text-xs">|Erro| + Incerteza ≤ EMA</p>
                      </div>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-5 h-5" />
                      <div>
                        <p className="font-medium">❌ Não conforme</p>
                        <p className="text-xs">|Erro| + Incerteza &gt; EMA</p>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Custo */}
            <div>
              <Label htmlFor="custo">Custo (R$)</Label>
              <Input
                id="custo"
                type="number"
                step="0.01"
                min="0"
                value={formData.custo}
                onChange={(e) => setFormData(prev => ({ ...prev, custo: e.target.value }))}
                placeholder="Ex: 150.00"
              />
            </div>

            {/* Observações */}
            <div>
              <Label htmlFor="observacoes">Observações</Label>
              <Textarea
                id="observacoes"
                value={formData.observacoes}
                onChange={(e) => setFormData(prev => ({ ...prev, observacoes: e.target.value }))}
                placeholder="Comentários técnicos..."
                rows={3}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSubmit}>
              {editingCalibration ? 'Salvar' : 'Registrar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar exclusão</AlertDialogTitle>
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
    </div>
  );
}
