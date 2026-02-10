import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { getInstruments, getLocations, getInstrumentTypes, addInstrument, updateInstrument, generateId, addLog, getLocationById, getInstrumentTypeById, getOpenMaintenanceByInstrument } from '@/lib/storage';
import { markBackupOutdated } from '@/lib/backupStatus';
import { getCalibrationInfo, CALIBRATION_STATUS_CONFIG } from '@/lib/calibration';
import type { Instrument, InstrumentType, InstrumentCategory, InstrumentStatus, Location, MeasurementUnit, InstrumentTechnology } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { Plus, Pencil, Package, Eye, ArrowLeftRight, Upload, EyeOff, RotateCcw } from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Switch } from '@/components/ui/switch';
import ExchangeDialog from '@/components/exchanges/ExchangeDialog';
import ImportDataDialog from '@/components/import/ImportDataDialog';
import RegisterMaintenanceDialog from '@/components/maintenance/RegisterMaintenanceDialog';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';

const INSTRUMENT_CATEGORIES: { value: InstrumentCategory; label: string }[] = [
  { value: 'dimensional', label: 'Dimensional' },
  { value: 'massa', label: 'Massa' },
  { value: 'pressao', label: 'Pressão' },
  { value: 'temperatura', label: 'Temperatura' },
  { value: 'torque', label: 'Torque' },
  { value: 'eletrico', label: 'Elétrico' },
  { value: 'outro', label: 'Outro' },
];

const STATUS_OPTIONS: { value: InstrumentStatus; label: string; className: string }[] = [
  { value: 'disponivel', label: 'Disponível', className: 'status-disponivel' },
  { value: 'em_uso', label: 'Em Uso', className: 'status-em-uso' },
  { value: 'calibracao', label: 'Calibração', className: 'status-manutencao' },
  { value: 'manutencao', label: 'Manutenção', className: 'status-manutencao' },
  { value: 'inativo', label: 'Inativo', className: 'status-inativo' },
];

const MEASUREMENT_UNITS: { value: MeasurementUnit; label: string }[] = [
  { value: 'mm', label: 'mm (milímetro)' },
  { value: 'cm', label: 'cm (centímetro)' },
  { value: 'm', label: 'm (metro)' },
  { value: 'kg', label: 'kg (quilograma)' },
  { value: 'g', label: 'g (grama)' },
  { value: 'bar', label: 'bar' },
  { value: 'psi', label: 'psi' },
  { value: '°C', label: '°C (Celsius)' },
  { value: '°F', label: '°F (Fahrenheit)' },
  { value: 'N', label: 'N (Newton)' },
  { value: 'Nm', label: 'Nm (Newton-metro)' },
  { value: 'V', label: 'V (Volt)' },
  { value: 'A', label: 'A (Ampere)' },
  { value: 'Ω', label: 'Ω (Ohm)' },
  { value: 'outro', label: 'Outro' },
];

import type { ItemCategory } from '@/types';

interface InstrumentsPageProps {
  categoriaItem?: ItemCategory;
}

const CATEGORY_CONFIG: Record<ItemCategory, { title: string; singular: string; plural: string }> = {
  instrumento: { title: 'Instrumentos', singular: 'Instrumento', plural: 'instrumentos' },
  balanca: { title: 'Balanças', singular: 'Balança', plural: 'balanças' },
  amperimetro: { title: 'Amperímetros', singular: 'Amperímetro', plural: 'amperímetros' },
  maquina: { title: 'Aferições de Máquinas', singular: 'Máquina', plural: 'máquinas' },
};

export default function InstrumentsPage({ categoriaItem = 'instrumento' }: InstrumentsPageProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const config = CATEGORY_CONFIG[categoriaItem];
  const allInstruments = getInstruments();
  const [showHidden, setShowHidden] = useState(false);
  const [hideConfirmInstrument, setHideConfirmInstrument] = useState<Instrument | null>(null);
  const [instruments, setInstruments] = useState<Instrument[]>(
    allInstruments.filter(i => (i.categoriaItem || 'instrumento') === categoriaItem && !i.oculto)
  );
  const [locations] = useState<Location[]>(getLocations().filter(l => l.ativo));
  const [instrumentTypes] = useState<InstrumentType[]>(getInstrumentTypes().filter(t => t.ativo && (t.aplicavelPara === categoriaItem || t.aplicavelPara === 'todos' || !t.aplicavelPara)));
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingInstrument, setEditingInstrument] = useState<Instrument | null>(null);
  const [isExchangeDialogOpen, setIsExchangeDialogOpen] = useState(false);
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false);
  
  // Maintenance dialog state
  const [isMaintenanceDialogOpen, setIsMaintenanceDialogOpen] = useState(false);
  const [pendingMaintenanceInstrument, setPendingMaintenanceInstrument] = useState<Instrument | null>(null);
  const [previousStatus, setPreviousStatus] = useState<InstrumentStatus | null>(null);

  // Filters
  const [filterLocal, setFilterLocal] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterTipo, setFilterTipo] = useState<string>('all');
  const [filterFaixa, setFilterFaixa] = useState<string>('all');
  const [filterCalibracao, setFilterCalibracao] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Lista de faixas únicas para o filtro
  const faixasDisponiveis = useMemo(() => {
    const faixas = instruments
      .map(i => i.faixa)
      .filter((faixa): faixa is string => Boolean(faixa && faixa.trim()));
    return Array.from(new Set(faixas)).sort();
  }, [instruments]);

  // Form state
  const [formData, setFormData] = useState({
    tag: '',
    nome: '',
    tipoInstrumentoId: '',
    localAtualId: '',
    status: 'disponivel' as InstrumentStatus,
    observacoes: '',
    fabricante: '',
    faixa: '',
    tecnologia: '' as InstrumentTechnology | '',
    unidadeMedicao: 'outro' as MeasurementUnit,
  });

  const canEdit = user?.perfil === 'admin' || user?.perfil === 'operador';

  // Dados de calibração calculados para cada instrumento
  const instrumentsWithCalibration = useMemo(() => {
    return instruments.map(instrument => ({
      ...instrument,
      calibrationInfo: getCalibrationInfo(instrument.id),
    }));
  }, [instruments]);

  const filteredInstruments = useMemo(() => {
    return instrumentsWithCalibration.filter(instrument => {
      const matchLocal = filterLocal === 'all' || instrument.localAtualId === filterLocal;
      const matchStatus = filterStatus === 'all' || instrument.status === filterStatus;
      const matchTipo = filterTipo === 'all' || instrument.tipoInstrumentoId === filterTipo;
      const matchFaixa = filterFaixa === 'all' || 
        (filterFaixa === 'sem_faixa' ? !instrument.faixa?.trim() : instrument.faixa === filterFaixa);
      const matchCalibracao = filterCalibracao === 'all' || instrument.calibrationInfo.status === filterCalibracao;
      const matchSearch = !searchTerm || 
        instrument.tag.toLowerCase().includes(searchTerm.toLowerCase()) ||
        instrument.nome.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (instrument.faixa && instrument.faixa.toLowerCase().includes(searchTerm.toLowerCase()));
      
      return matchLocal && matchStatus && matchTipo && matchFaixa && matchCalibracao && matchSearch;
    });
  }, [instrumentsWithCalibration, filterLocal, filterStatus, filterTipo, filterFaixa, filterCalibracao, searchTerm]);

  const refreshInstruments = () => {
    const all = getInstruments().filter(i => (i.categoriaItem || 'instrumento') === categoriaItem);
    setInstruments(showHidden ? all : all.filter(i => !i.oculto));
  };

  // Handle hide instrument
  const handleHideInstrument = (instrument: Instrument) => {
    updateInstrument(instrument.id, {
      oculto: true,
      dataOcultacao: new Date().toISOString(),
      ocultadoPorUsuarioId: user?.id,
      ocultadoPorUsuarioNome: user?.nome,
    });
    addLog('instrumento_ocultado', `Instrumento "${instrument.tag}" ocultado`, user?.nome || '', user?.id || '', instrument.id);
    markBackupOutdated();
    toast.success(`${config.singular} "${instrument.tag}" ocultado`);
    setHideConfirmInstrument(null);
    refreshInstruments();
  };

  // Handle unhide instrument
  const handleUnhideInstrument = (instrument: Instrument) => {
    updateInstrument(instrument.id, {
      oculto: false,
      dataOcultacao: undefined,
      ocultadoPorUsuarioId: undefined,
      ocultadoPorUsuarioNome: undefined,
    });
    addLog('instrumento_reexibido', `Instrumento "${instrument.tag}" reexibido`, user?.nome || '', user?.id || '', instrument.id);
    markBackupOutdated();
    toast.success(`${config.singular} "${instrument.tag}" reexibido`);
    refreshInstruments();
  };

  // Toggle show hidden
  const toggleShowHidden = (checked: boolean) => {
    setShowHidden(checked);
    const all = getInstruments().filter(i => (i.categoriaItem || 'instrumento') === categoriaItem);
    setInstruments(checked ? all : all.filter(i => !i.oculto));
  };

  const openCreateDialog = () => {
    setEditingInstrument(null);
    setFormData({
      tag: '',
      nome: '',
      tipoInstrumentoId: instrumentTypes[0]?.id || '',
      localAtualId: '',
      status: 'disponivel',
      observacoes: '',
      fabricante: '',
      faixa: '',
      tecnologia: '',
      unidadeMedicao: 'outro',
    });
    setIsDialogOpen(true);
  };

  const openEditDialog = (instrument: Instrument) => {
    setEditingInstrument(instrument);
    setFormData({
      tag: instrument.tag,
      nome: instrument.nome,
      tipoInstrumentoId: instrument.tipoInstrumentoId || '',
      localAtualId: instrument.localAtualId || '',
      status: instrument.status,
      observacoes: instrument.observacoes || '',
      fabricante: instrument.fabricante,
      faixa: instrument.faixa || '',
      tecnologia: instrument.tecnologia || '',
      unidadeMedicao: instrument.unidadeMedicao || 'outro',
    });
    setIsDialogOpen(true);
  };

  const handleSubmit = () => {
    if (!formData.tag.trim()) {
      toast.error('Código é obrigatório');
      return;
    }
    if (!formData.nome.trim()) {
      toast.error('Nome é obrigatório');
      return;
    }
    if (!formData.tipoInstrumentoId) {
      toast.error('Tipo de instrumento é obrigatório');
      return;
    }

    const now = new Date().toISOString();

    if (editingInstrument) {
      // Verificar se está mudando para "manutencao"
      const wasNotMaintenance = editingInstrument.status !== 'manutencao';
      const isNowMaintenance = formData.status === 'manutencao';
      
      if (wasNotMaintenance && isNowMaintenance) {
        // Verificar se já existe manutenção aberta
        const existingMaintenance = getOpenMaintenanceByInstrument(editingInstrument.id);
        
        if (existingMaintenance) {
          // Já existe manutenção aberta - só atualiza o status
          updateInstrument(editingInstrument.id, {
            tag: formData.tag.trim(),
            nome: formData.nome.trim(),
            tipoInstrumentoId: formData.tipoInstrumentoId,
            localAtualId: formData.localAtualId || undefined,
            status: formData.status,
            observacoes: formData.observacoes.trim() || undefined,
            fabricante: formData.fabricante.trim(),
            faixa: formData.faixa.trim() || undefined,
            tecnologia: formData.tecnologia || undefined,
            unidadeMedicao: formData.unidadeMedicao,
          });
          addLog('instrumento_editado', `Instrumento "${formData.tag}" editado`, user?.nome || '', user?.id || '', editingInstrument.id);
          markBackupOutdated();
          toast.success('Instrumento atualizado com sucesso!');
          setIsDialogOpen(false);
          refreshInstruments();
        } else {
          // Precisa registrar nova manutenção - salva dados e abre modal
          setPreviousStatus(editingInstrument.status);
          
          // Atualiza instrumento com dados do formulário (exceto status por enquanto)
          updateInstrument(editingInstrument.id, {
            tag: formData.tag.trim(),
            nome: formData.nome.trim(),
            tipoInstrumentoId: formData.tipoInstrumentoId,
            localAtualId: formData.localAtualId || undefined,
            status: 'manutencao', // Define status como manutenção
            observacoes: formData.observacoes.trim() || undefined,
            fabricante: formData.fabricante.trim(),
            faixa: formData.faixa.trim() || undefined,
            tecnologia: formData.tecnologia || undefined,
            unidadeMedicao: formData.unidadeMedicao,
          });
          
          // Cria instrumento temporário com dados atualizados para o modal
          const updatedInstrument: Instrument = {
            ...editingInstrument,
            tag: formData.tag.trim(),
            nome: formData.nome.trim(),
          };
          
          setPendingMaintenanceInstrument(updatedInstrument);
          setIsDialogOpen(false);
          setIsMaintenanceDialogOpen(true);
        }
        return;
      }

      // Edição normal (não está entrando em manutenção)
      updateInstrument(editingInstrument.id, {
        tag: formData.tag.trim(),
        nome: formData.nome.trim(),
        tipoInstrumentoId: formData.tipoInstrumentoId,
        localAtualId: formData.localAtualId || undefined,
        status: formData.status,
        observacoes: formData.observacoes.trim() || undefined,
        fabricante: formData.fabricante.trim(),
        faixa: formData.faixa.trim() || undefined,
        tecnologia: formData.tecnologia || undefined,
        unidadeMedicao: formData.unidadeMedicao,
      });
      addLog('instrumento_editado', `Instrumento "${formData.tag}" editado`, user?.nome || '', user?.id || '', editingInstrument.id);
      markBackupOutdated();
      toast.success('Instrumento atualizado com sucesso!');
    } else {
      // Verificar duplicidade de tag
      const existingInstrument = instruments.find(i => i.tag.toLowerCase() === formData.tag.trim().toLowerCase());
      if (existingInstrument) {
        toast.error('Já existe um instrumento com este código');
        return;
      }

      // Criar
      const newInstrument: Instrument = {
        id: generateId(),
        tag: formData.tag.trim(),
        nome: formData.nome.trim(),
        categoriaItem,
        tipoInstrumentoId: formData.tipoInstrumentoId,
        localAtualId: formData.localAtualId || undefined,
        status: formData.status,
        observacoes: formData.observacoes.trim() || undefined,
        fabricante: formData.fabricante.trim(),
        faixa: formData.faixa.trim() || undefined,
        tecnologia: formData.tecnologia || undefined,
        unidadeMedicao: formData.unidadeMedicao,
        requerCalibracao: true,
        dataCriacao: now,
        dataAtualizacao: now,
      };
      
      // Se novo instrumento está sendo criado com status manutenção
      if (formData.status === 'manutencao') {
        addInstrument(newInstrument);
        setPreviousStatus('disponivel');
        setPendingMaintenanceInstrument(newInstrument);
        setIsDialogOpen(false);
        setIsMaintenanceDialogOpen(true);
        return;
      }
      
      addInstrument(newInstrument);
      addLog('instrumento_criado', `Instrumento "${formData.tag}" criado`, user?.nome || '', user?.id || '', newInstrument.id);
      markBackupOutdated();
      toast.success('Instrumento criado com sucesso!');
    }

    setIsDialogOpen(false);
    refreshInstruments();
  };

  // Callback quando registro de manutenção é confirmado
  const handleMaintenanceSuccess = () => {
    setIsMaintenanceDialogOpen(false);
    setPendingMaintenanceInstrument(null);
    setPreviousStatus(null);
    refreshInstruments();
  };

  // Callback quando registro de manutenção é cancelado
  const handleMaintenanceCancel = () => {
    // Reverter status do instrumento
    if (pendingMaintenanceInstrument && previousStatus) {
      updateInstrument(pendingMaintenanceInstrument.id, { status: previousStatus });
      markBackupOutdated();
      toast.info('Status do instrumento revertido');
    }
    setIsMaintenanceDialogOpen(false);
    setPendingMaintenanceInstrument(null);
    setPreviousStatus(null);
    refreshInstruments();
  };

  const getStatusBadge = (status: InstrumentStatus) => {
    const statusMap: Record<InstrumentStatus, { label: string; className: string }> = {
      disponivel: {
        label: 'Disponível',
        className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
      },
      em_uso: {
        label: 'Em Uso',
        className: 'bg-violet-500/15 text-violet-700 dark:text-violet-400 border-violet-500/30',
      },
      calibracao: {
        label: 'Calibração',
        className: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30',
      },
      manutencao: {
        label: 'Manutenção',
        className: 'bg-orange-500/15 text-orange-700 dark:text-orange-400 border-orange-500/30',
      },
      inativo: {
        label: 'Inativo',
        className: 'bg-gray-500/15 text-gray-600 dark:text-gray-400 border-gray-500/30',
      },
    };
    const config = statusMap[status] || { label: status, className: 'bg-gray-100 text-gray-600' };
    return (
      <Badge className={config.className}>
        {config.label}
      </Badge>
    );
  };

  const getLocationName = (localId?: string) => {
    if (!localId) return '-';
    const location = getLocationById(localId);
    return location?.nome || '-';
  };

  const getTypeName = (tipoId?: string) => {
    if (!tipoId) return '-';
    const tipo = getInstrumentTypeById(tipoId);
    return tipo?.nome || '-';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{config.title}</h1>
          <p className="text-muted-foreground">Gerencie os {config.plural} do sistema</p>
        </div>
        <div className="flex gap-2">
          {canEdit && (
            <>
              <Button variant="outline" onClick={() => setIsImportDialogOpen(true)}>
                <Upload className="w-4 h-4 mr-2" />
                Importar
              </Button>
              <Button variant="outline" onClick={() => setIsExchangeDialogOpen(true)}>
                <ArrowLeftRight className="w-4 h-4 mr-2" />
                Efetuar Troca
              </Button>
              <Button onClick={openCreateDialog}>
                <Plus className="w-4 h-4 mr-2" />
                Novo {config.singular}
              </Button>
            </>
          )}
          {canEdit && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Switch checked={showHidden} onCheckedChange={toggleShowHidden} />
              <span className="flex items-center gap-1">
                <EyeOff className="w-3 h-3" />
                Ocultos
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="card-industrial p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <Label className="text-xs text-muted-foreground">Buscar</Label>
            <Input
              placeholder="Código ou nome..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Local</Label>
            <Select value={filterLocal} onValueChange={setFilterLocal}>
              <SelectTrigger>
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                {locations.map(location => (
                  <SelectItem key={location.id} value={location.id}>
                    {location.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Status</Label>
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger>
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                {STATUS_OPTIONS.map(status => (
                  <SelectItem key={status.value} value={status.value}>
                    {status.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Tipo</Label>
            <Select value={filterTipo} onValueChange={setFilterTipo}>
              <SelectTrigger>
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                {instrumentTypes.map(tipo => (
                  <SelectItem key={tipo.id} value={tipo.id}>
                    {tipo.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Faixa</Label>
            <Select value={filterFaixa} onValueChange={setFilterFaixa}>
              <SelectTrigger>
                <SelectValue placeholder="Todas" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                <SelectItem value="sem_faixa">Sem faixa</SelectItem>
                {faixasDisponiveis.map(faixa => (
                  <SelectItem key={faixa} value={faixa}>
                    {faixa}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Calibração</Label>
            <Select value={filterCalibracao} onValueChange={setFilterCalibracao}>
              <SelectTrigger>
                <SelectValue placeholder="Todas" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                <SelectItem value="valida">🟢 Válida</SelectItem>
                <SelectItem value="vence_em_breve">🟡 Vence em breve</SelectItem>
                <SelectItem value="vencida">🔴 Vencida</SelectItem>
                <SelectItem value="nao_conforme">❌ Não conforme</SelectItem>
                <SelectItem value="sem_calibracao">⚪ Sem calibração</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="card-industrial overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Código</TableHead>
              <TableHead>Nome</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Faixa</TableHead>
              <TableHead>Local Atual</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Última Calibração</TableHead>
              <TableHead>Vencimento</TableHead>
              <TableHead>Status Calibração</TableHead>
              <TableHead className="text-right">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredInstruments.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10} className="text-center py-8 text-muted-foreground">
                  <Package className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  Nenhum {config.singular.toLowerCase()} encontrado
                </TableCell>
              </TableRow>
            ) : (
              filteredInstruments.map((instrument) => {
                const calConfig = CALIBRATION_STATUS_CONFIG[instrument.calibrationInfo.status];
                return (
                  <TableRow key={instrument.id} className={instrument.oculto ? 'opacity-50' : ''}>
                    <TableCell className="font-mono font-medium whitespace-nowrap">
                      {instrument.tag}
                      {instrument.oculto && (
                        <Badge variant="outline" className="ml-2 text-[10px] bg-muted">Oculto</Badge>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{instrument.nome}</TableCell>
                    <TableCell className="whitespace-nowrap">{getTypeName(instrument.tipoInstrumentoId)}</TableCell>
                    <TableCell className="text-muted-foreground whitespace-nowrap">{instrument.faixa || '-'}</TableCell>
                    <TableCell className="whitespace-nowrap">{getLocationName(instrument.localAtualId)}</TableCell>
                    <TableCell className="whitespace-nowrap">{getStatusBadge(instrument.status)}</TableCell>
                    <TableCell className="text-sm whitespace-nowrap">
                      {instrument.calibrationInfo.ultimaCalibracao 
                        ? format(parseISO(instrument.calibrationInfo.ultimaCalibracao), 'dd/MM/yyyy', { locale: ptBR })
                        : '-'
                      }
                    </TableCell>
                    <TableCell className="text-sm whitespace-nowrap">
                      {instrument.calibrationInfo.dataVencimento 
                        ? format(parseISO(instrument.calibrationInfo.dataVencimento), 'dd/MM/yyyy', { locale: ptBR })
                        : '-'
                      }
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <Badge className={calConfig.className}>
                        {calConfig.icon} {calConfig.label}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => navigate(`/${{ instrumento: 'instrumentos', balanca: 'balancas', amperimetro: 'amperimetros', maquina: 'afericoes-maquinas' }[categoriaItem]}/${instrument.id}`)}
                        >
                          <Eye className="w-4 h-4" />
                        </Button>
                        {canEdit && (
                          <>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openEditDialog(instrument)}
                            >
                              <Pencil className="w-4 h-4" />
                            </Button>
                            {instrument.oculto ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleUnhideInstrument(instrument)}
                                title="Reexibir"
                              >
                                <RotateCcw className="w-4 h-4" />
                              </Button>
                            ) : (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setHideConfirmInstrument(instrument)}
                                title="Ocultar"
                              >
                                <EyeOff className="w-4 h-4" />
                              </Button>
                            )}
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
              {editingInstrument ? `Editar ${config.singular}` : `Novo ${config.singular}`}
            </DialogTitle>
            <DialogDescription>
              {editingInstrument 
                ? `Atualize as informações do ${config.singular.toLowerCase()}`
                : `Preencha as informações para criar um novo ${config.singular.toLowerCase()}`
              }
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 max-h-[60vh] overflow-y-auto">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="tag">Código *</Label>
                <Input
                  id="tag"
                  value={formData.tag}
                  onChange={(e) => setFormData(prev => ({ ...prev, tag: e.target.value }))}
                  placeholder="Ex: PAQ-001"
                  className="font-mono"
                />
              </div>
              <div>
                <Label htmlFor="fabricante">Fabricante</Label>
                <Input
                  id="fabricante"
                  value={formData.fabricante}
                  onChange={(e) => setFormData(prev => ({ ...prev, fabricante: e.target.value }))}
                  placeholder="Ex: Mitutoyo"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="nome">Nome/Descrição *</Label>
              <Input
                id="nome"
                value={formData.nome}
                onChange={(e) => setFormData(prev => ({ ...prev, nome: e.target.value }))}
                placeholder="Ex: Paquímetro Digital 150mm"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="tipoInstrumentoId">Tipo de Instrumento *</Label>
                <Select
                  value={formData.tipoInstrumentoId}
                  onValueChange={(value) => setFormData(prev => ({ ...prev, tipoInstrumentoId: value }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione o tipo..." />
                  </SelectTrigger>
                  <SelectContent>
                    {instrumentTypes.length === 0 ? (
                      <SelectItem value="none" disabled>Cadastre um tipo primeiro</SelectItem>
                    ) : (
                      instrumentTypes.map(tipo => (
                        <SelectItem key={tipo.id} value={tipo.id}>
                          {tipo.nome} ({tipo.periodicidadeCalibracaoMeses} meses)
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="status">Status *</Label>
                <Select
                  value={formData.status}
                  onValueChange={(value: InstrumentStatus) => setFormData(prev => ({ ...prev, status: value }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUS_OPTIONS.map(status => (
                      <SelectItem key={status.value} value={status.value}>
                        {status.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label htmlFor="localAtualId">Local Atual</Label>
              <Select
                value={formData.localAtualId || "none"}
                onValueChange={(value) => setFormData(prev => ({ ...prev, localAtualId: value === "none" ? "" : value }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Nenhum</SelectItem>
                  {locations.map(location => (
                    <SelectItem key={location.id} value={location.id}>
                      {location.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Faixa e Unidade */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="faixa">Faixa de Trabalho</Label>
                <Input
                  id="faixa"
                  value={formData.faixa}
                  onChange={(e) => setFormData(prev => ({ ...prev, faixa: e.target.value }))}
                  placeholder="Ex: 0-150 mm"
                />
              </div>
              <div>
                <Label htmlFor="unidadeMedicao">Unidade de Medição</Label>
                <Select
                  value={formData.unidadeMedicao}
                  onValueChange={(value: MeasurementUnit) => setFormData(prev => ({ ...prev, unidadeMedicao: value }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MEASUREMENT_UNITS.map(u => (
                      <SelectItem key={u.value} value={u.value}>{u.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Tecnologia */}
            <div>
              <Label htmlFor="tecnologia">Tecnologia</Label>
              <Select
                value={formData.tecnologia || "none"}
                onValueChange={(value) => setFormData(prev => ({ 
                  ...prev, 
                  tecnologia: value === "none" ? '' : value as InstrumentTechnology 
                }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Não especificado</SelectItem>
                  <SelectItem value="analogico">Analógico</SelectItem>
                  <SelectItem value="digital">Digital</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="observacoes">Observações</Label>
              <Textarea
                id="observacoes"
                value={formData.observacoes}
                onChange={(e) => setFormData(prev => ({ ...prev, observacoes: e.target.value }))}
                placeholder="Observações adicionais..."
                rows={3}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSubmit}>
              {editingInstrument ? 'Salvar' : 'Criar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Exchange Dialog */}
      <ExchangeDialog
        open={isExchangeDialogOpen}
        onOpenChange={setIsExchangeDialogOpen}
        onSuccess={refreshInstruments}
      />

      {/* Import Dialog */}
      <ImportDataDialog
        open={isImportDialogOpen}
        onOpenChange={setIsImportDialogOpen}
        onSuccess={refreshInstruments}
        importCategory={categoriaItem}
      />

      {/* Register Maintenance Dialog */}
      <RegisterMaintenanceDialog
        open={isMaintenanceDialogOpen}
        onOpenChange={setIsMaintenanceDialogOpen}
        instrument={pendingMaintenanceInstrument}
        userId={user?.id || ''}
        userName={user?.nome || ''}
        onSuccess={handleMaintenanceSuccess}
        onCancel={handleMaintenanceCancel}
      />

      {/* Hide Confirm Dialog */}
      <AlertDialog open={!!hideConfirmInstrument} onOpenChange={(open) => !open && setHideConfirmInstrument(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ocultar {config.singular}?</AlertDialogTitle>
            <AlertDialogDescription>
              O {config.singular.toLowerCase()} <strong>{hideConfirmInstrument?.tag}</strong> não aparecerá na lista até ser reexibido. Ele não será apagado.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => hideConfirmInstrument && handleHideInstrument(hideConfirmInstrument)}>
              Ocultar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
