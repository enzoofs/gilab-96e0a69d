import { useState, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { getInstrumentTypes, addInstrumentType, updateInstrumentType, generateId, addLog } from '@/lib/storage';
import { markBackupOutdated } from '@/lib/backupStatus';
import { isMesaInspecao } from '@/lib/calibration';
import type { InstrumentType, InstrumentCategory, MeasurementUnit } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';
import { Plus, Pencil, Ruler, AlertCircle, Upload } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ImportInstrumentTypesDialog } from '@/components/instrumentTypes';


const CATEGORIES: { value: InstrumentCategory; label: string }[] = [
  { value: 'dimensional', label: 'Dimensional' },
  { value: 'massa', label: 'Massa' },
  { value: 'pressao', label: 'Pressão' },
  { value: 'temperatura', label: 'Temperatura' },
  { value: 'torque', label: 'Torque' },
  { value: 'eletrico', label: 'Elétrico' },
  { value: 'magnetico', label: 'Magnético' },
  { value: 'outro', label: 'Outro' },
];

const UNITS: { value: MeasurementUnit; label: string }[] = [
  { value: 'mm', label: 'mm' },
  { value: 'cm', label: 'cm' },
  { value: 'm', label: 'm' },
  { value: 'kg', label: 'kg' },
  { value: 'g', label: 'g' },
  { value: 'bar', label: 'bar' },
  { value: 'psi', label: 'psi' },
  { value: '°C', label: '°C' },
  { value: '°F', label: '°F' },
  { value: 'N', label: 'N' },
  { value: 'Nm', label: 'Nm' },
  { value: 'V', label: 'V' },
  { value: 'A', label: 'A' },
  { value: 'Ω', label: 'Ω' },
  { value: 'G', label: 'G (Gauss)' },
  { value: 'outro', label: 'Outro' },
];

export default function InstrumentTypesPage() {
  const { user } = useAuth();
  const [types, setTypes] = useState<InstrumentType[]>(getInstrumentTypes());
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [editingType, setEditingType] = useState<InstrumentType | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategoria, setFilterCategoria] = useState<string>('all');

  // Form state
  const [formData, setFormData] = useState({
    nome: '',
    categoria: 'dimensional' as InstrumentCategory,
    aplicavelPara: 'todos' as 'instrumento' | 'balanca' | 'amperimetro' | 'maquina' | 'todos',
    unidadeMedicao: 'mm' as MeasurementUnit,
    faixaTrabalho: '',
    resolucao: '',
    erroMaximoAdmissivel: '',
    criterioMesaMmPorM: '',
    periodicidadeCalibracaoMeses: 12,
    requerCalibracao: true,
    minimoQuantidade: '',
    descricao: '',
  });


  const canEdit = user?.perfil === 'admin' || user?.perfil === 'operador';

  const filteredTypes = useMemo(() => {
    return types
      .filter(t => t.ativo)
      .filter(type => {
        const matchCategoria = filterCategoria === 'all' || type.categoria === filterCategoria;
        const matchSearch = !searchTerm || 
          type.nome.toLowerCase().includes(searchTerm.toLowerCase()) ||
          (type.descricao && type.descricao.toLowerCase().includes(searchTerm.toLowerCase()));
        return matchCategoria && matchSearch;
      });
  }, [types, filterCategoria, searchTerm]);

  const refreshTypes = () => {
    setTypes(getInstrumentTypes());
  };

  const resetForm = () => {
    setFormData({
      nome: '',
      categoria: 'dimensional',
      aplicavelPara: 'todos',
      unidadeMedicao: 'mm',
      faixaTrabalho: '',
      resolucao: '',
      erroMaximoAdmissivel: '',
      criterioMesaMmPorM: '',
      periodicidadeCalibracaoMeses: 12,
      requerCalibracao: true,
      minimoQuantidade: '',
      descricao: '',
    });
  };


  const openCreateDialog = () => {
    setEditingType(null);
    resetForm();
    setIsDialogOpen(true);
  };

  const openEditDialog = (type: InstrumentType) => {
    setEditingType(type);
    setFormData({
      nome: type.nome,
      categoria: type.categoria,
      aplicavelPara: type.aplicavelPara || 'todos',
      unidadeMedicao: type.unidadeMedicao,
      faixaTrabalho: type.faixaTrabalho,
      resolucao: type.resolucao || '',
      erroMaximoAdmissivel: type.erroMaximoAdmissivel?.toString() || '',
      criterioMesaMmPorM: type.criterioMesaMmPorM?.toString() || '',
      periodicidadeCalibracaoMeses: type.periodicidadeCalibracaoMeses || 12,
      requerCalibracao: type.requerCalibracao,
      minimoQuantidade: type.minimoQuantidade?.toString() || '',
      descricao: type.descricao || '',
    });
    setIsDialogOpen(true);
  };

  const handleSubmit = () => {
    if (!formData.nome.trim()) {
      toast.error('Nome é obrigatório');
      return;
    }
    if (!formData.faixaTrabalho.trim()) {
      toast.error('Faixa de trabalho é obrigatória');
      return;
    }
    if (formData.requerCalibracao) {
      if (formData.periodicidadeCalibracaoMeses < 1) {
        toast.error('Periodicidade deve ser maior que zero');
        return;
      }
      const ema = parseFloat(formData.erroMaximoAdmissivel);
      if (isNaN(ema) || ema < 0) {
        toast.error('EMA deve ser um número >= 0 quando requer calibração');
        return;
      }
    }

    const now = new Date().toISOString();
    const ema = formData.erroMaximoAdmissivel ? parseFloat(formData.erroMaximoAdmissivel) : undefined;
    const minQtd = formData.minimoQuantidade ? parseInt(formData.minimoQuantidade) : undefined;

    // Critério da Mesa — só persiste se for Mesa de Inspeção
    const isMesa = (() => {
      const n = formData.nome.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      return n.includes('mesa de inspecao') || n.includes('mesa inspecao');
    })();
    let criterioMesa: number | undefined = undefined;
    if (isMesa && formData.criterioMesaMmPorM.trim() !== '') {
      const parsed = parseFloat(formData.criterioMesaMmPorM.replace(',', '.'));
      if (isNaN(parsed) || parsed <= 0) {
        toast.error('Critério da Mesa deve ser um número positivo (mm/m)');
        return;
      }
      criterioMesa = parsed;
    }

    if (editingType) {
      const oldMinimo = editingType.minimoQuantidade;
      const newMinimo = minQtd;
      
      updateInstrumentType(editingType.id, {
        nome: formData.nome.trim(),
        categoria: formData.categoria,
        aplicavelPara: formData.aplicavelPara,
        unidadeMedicao: formData.unidadeMedicao,
        faixaTrabalho: formData.faixaTrabalho.trim(),
        resolucao: formData.resolucao.trim() || undefined,
        erroMaximoAdmissivel: formData.requerCalibracao ? ema : undefined,
        criterioMesaMmPorM: isMesa ? criterioMesa : undefined,
        periodicidadeCalibracaoMeses: formData.requerCalibracao ? formData.periodicidadeCalibracaoMeses : undefined,
        requerCalibracao: formData.requerCalibracao,
        minimoQuantidade: minQtd,
        descricao: formData.descricao.trim() || undefined,
      });
      
      // Log específico se mudou o mínimo
      if (oldMinimo !== newMinimo) {
        addLog('configuracao_alterada', `Atualizou mínimo do tipo "${formData.nome}" para ${newMinimo || 0}`, user?.nome || '', user?.id || '');
      } else {
        addLog('configuracao_alterada', `Tipo de instrumento "${formData.nome}" editado`, user?.nome || '', user?.id || '');
      }
      markBackupOutdated();
      toast.success('Tipo atualizado com sucesso!');
    } else {
      // Check for duplicate name
      const existingType = types.find(t => t.nome.toLowerCase() === formData.nome.trim().toLowerCase() && t.ativo);
      if (existingType) {
        toast.error('Já existe um tipo com este nome');
        return;
      }

      const newType: InstrumentType = {
        id: generateId(),
        nome: formData.nome.trim(),
        categoria: formData.categoria,
        aplicavelPara: formData.aplicavelPara,
        unidadeMedicao: formData.unidadeMedicao,
        faixaTrabalho: formData.faixaTrabalho.trim(),
        resolucao: formData.resolucao.trim() || undefined,
        erroMaximoAdmissivel: formData.requerCalibracao ? ema : undefined,
        criterioMesaMmPorM: isMesa ? criterioMesa : undefined,
        periodicidadeCalibracaoMeses: formData.requerCalibracao ? formData.periodicidadeCalibracaoMeses : undefined,
        requerCalibracao: formData.requerCalibracao,
        minimoQuantidade: minQtd,
        descricao: formData.descricao.trim() || undefined,
        ativo: true,
        dataCriacao: now,
        dataAtualizacao: now,
      };
      addInstrumentType(newType);
      addLog('configuracao_alterada', `Tipo de instrumento "${formData.nome}" criado com periodicidade de ${formData.periodicidadeCalibracaoMeses} meses`, user?.nome || '', user?.id || '');
      markBackupOutdated();
      toast.success('Tipo criado com sucesso!');
    }

    setIsDialogOpen(false);
    refreshTypes();
  };

  const getCategoryLabel = (categoria: InstrumentCategory) => {
    return CATEGORIES.find(c => c.value === categoria)?.label || categoria;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Tipos de Instrumento</h1>
          <p className="text-muted-foreground">Defina tipos com periodicidade de calibração</p>
        </div>
        {canEdit && (
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setIsImportOpen(true)}>
              <Upload className="w-4 h-4 mr-2" />
              Importar Tipos
            </Button>
            <Button onClick={openCreateDialog}>
              <Plus className="w-4 h-4 mr-2" />
              Novo Tipo
            </Button>
          </div>
        )}
      </div>

      {/* Info Alert */}
      <Alert>
        <AlertCircle className="h-4 w-4" />
        <AlertDescription>
          A periodicidade definida aqui será usada para calcular automaticamente a data de vencimento das calibrações.
        </AlertDescription>
      </Alert>

      {/* Filters */}
      <div className="card-industrial p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <Label className="text-xs text-muted-foreground">Buscar</Label>
            <Input
              placeholder="Nome ou descrição..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Categoria</Label>
            <Select value={filterCategoria} onValueChange={setFilterCategoria}>
              <SelectTrigger>
                <SelectValue placeholder="Todas" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                {CATEGORIES.map(cat => (
                  <SelectItem key={cat.value} value={cat.value}>
                    {cat.label}
                  </SelectItem>
                ))}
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
              <TableHead>Nome</TableHead>
              <TableHead>Categoria</TableHead>
              <TableHead>Aplicável para</TableHead>
              <TableHead>Unidade</TableHead>
              <TableHead>Faixa</TableHead>
              <TableHead>EMA</TableHead>
              <TableHead>Critério Mesa</TableHead>
              <TableHead>Periodicidade</TableHead>
              <TableHead className="text-right">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredTypes.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-8 text-muted-foreground">
                  <Ruler className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  Nenhum tipo cadastrado
                </TableCell>
              </TableRow>
            ) : (
              filteredTypes.map((type) => (
                <TableRow key={type.id}>
                  <TableCell className="font-medium">{type.nome}</TableCell>
                  <TableCell>
                    <Badge variant="outline">
                      {getCategoryLabel(type.categoria)}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-xs">
                      {{ todos: 'Todos', instrumento: 'Instrumentos', balanca: 'Balanças', amperimetro: 'Amperímetros', maquina: 'Máquinas' }[type.aplicavelPara || 'todos']}
                    </Badge>
                  </TableCell>
                  <TableCell>{type.unidadeMedicao}</TableCell>
                  <TableCell className="max-w-[150px] truncate">{type.faixaTrabalho}</TableCell>
                  <TableCell>
                    {type.erroMaximoAdmissivel !== undefined && type.erroMaximoAdmissivel !== null ? (
                      <span className="font-mono text-sm">
                        ±{type.erroMaximoAdmissivel} {type.unidadeMedicao}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">-</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {isMesaInspecao(type) ? (
                      type.criterioMesaMmPorM != null ? (
                        <span className="font-mono text-sm">
                          {type.criterioMesaMmPorM} mm/m
                        </span>
                      ) : (
                        <span className="text-muted-foreground text-xs italic">não configurado</span>
                      )
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {type.periodicidadeCalibracaoMeses ? (
                      <span className="font-mono text-primary font-medium">
                        {type.periodicidadeCalibracaoMeses} meses
                      </span>
                    ) : (
                      <span className="text-muted-foreground">-</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {canEdit && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEditDialog(type)}
                      >
                        <Pencil className="w-4 h-4" />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Create/Edit Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-md max-h-[85vh] flex flex-col p-0">
          <DialogHeader className="shrink-0 px-6 pt-6 pb-2">
            <DialogTitle>
              {editingType ? 'Editar Tipo de Instrumento' : 'Novo Tipo de Instrumento'}
            </DialogTitle>
            <DialogDescription>
              {editingType 
                ? 'Atualize as informações do tipo. Alterações na periodicidade não afetam calibrações já registradas.'
                : 'Cadastre um novo tipo com sua periodicidade de calibração'
              }
            </DialogDescription>
          </DialogHeader>
          
          <div className="flex-1 overflow-y-auto min-h-0 px-6 py-4 space-y-4">
            <div>
              <Label htmlFor="nome">Nome do Tipo *</Label>
              <Input
                id="nome"
                value={formData.nome}
                onChange={(e) => setFormData(prev => ({ ...prev, nome: e.target.value }))}
                placeholder="Ex: Paquímetro Digital"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="categoria">Categoria</Label>
                <Select
                  value={formData.categoria}
                  onValueChange={(value: InstrumentCategory) => setFormData(prev => ({ ...prev, categoria: value }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map(cat => (
                      <SelectItem key={cat.value} value={cat.value}>
                        {cat.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="aplicavelPara">Aplicável para</Label>
                <Select
                  value={formData.aplicavelPara}
                  onValueChange={(value: 'instrumento' | 'balanca' | 'amperimetro' | 'maquina' | 'todos') => setFormData(prev => ({ ...prev, aplicavelPara: value }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todos</SelectItem>
                    <SelectItem value="instrumento">Instrumentos</SelectItem>
                    <SelectItem value="balanca">Balanças</SelectItem>
                    <SelectItem value="amperimetro">Amperímetros</SelectItem>
                    <SelectItem value="maquina">Máquinas</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="unidadeMedicao">Unidade *</Label>
                <Select
                  value={formData.unidadeMedicao}
                  onValueChange={(value: MeasurementUnit) => setFormData(prev => ({ ...prev, unidadeMedicao: value }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {UNITS.map(unit => (
                      <SelectItem key={unit.value} value={unit.value}>
                        {unit.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="faixaTrabalho">Faixa de Trabalho *</Label>
                <Input
                  id="faixaTrabalho"
                  value={formData.faixaTrabalho}
                  onChange={(e) => setFormData(prev => ({ ...prev, faixaTrabalho: e.target.value }))}
                  placeholder="Ex: 0-150 mm"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="resolucao">Resolução</Label>
              <Input
                id="resolucao"
                value={formData.resolucao}
                onChange={(e) => setFormData(prev => ({ ...prev, resolucao: e.target.value }))}
                placeholder="Ex: 0.01 mm"
              />
            </div>

            <div className="flex items-center space-x-2 py-2">
              <Checkbox
                id="requerCalibracao"
                checked={formData.requerCalibracao}
                onCheckedChange={(checked) => setFormData(prev => ({ ...prev, requerCalibracao: !!checked }))}
              />
              <Label htmlFor="requerCalibracao" className="cursor-pointer">
                Requer calibração periódica
              </Label>
            </div>

            {formData.requerCalibracao && (
              <div className="grid grid-cols-2 gap-4 pl-6 border-l-2 border-primary/20">
                <div>
                  <Label htmlFor="periodicidade">Periodicidade (meses) *</Label>
                  <Input
                    id="periodicidade"
                    type="number"
                    min={1}
                    max={120}
                    value={formData.periodicidadeCalibracaoMeses}
                    onChange={(e) => setFormData(prev => ({ ...prev, periodicidadeCalibracaoMeses: parseInt(e.target.value) || 12 }))}
                  />
                </div>
                <div>
                  <Label htmlFor="ema">EMA *</Label>
                  <Input
                    id="ema"
                    type="number"
                    step="0.001"
                    min={0}
                    value={formData.erroMaximoAdmissivel}
                    onChange={(e) => setFormData(prev => ({ ...prev, erroMaximoAdmissivel: e.target.value }))}
                    placeholder="Ex: 0.02"
                  />
                </div>
              </div>
            )}

            {/* Critério da Mesa — exclusivo para Mesa de Inspeção */}
            {(() => {
              const n = formData.nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
              const isMesa = n.includes('mesa de inspecao') || n.includes('mesa inspecao');
              if (!isMesa) return null;
              return (
                <div className="pl-6 border-l-2 border-primary/20">
                  <Label htmlFor="criterioMesa">Critério da Mesa (mm/m)</Label>
                  <Input
                    id="criterioMesa"
                    type="text"
                    inputMode="decimal"
                    value={formData.criterioMesaMmPorM}
                    onChange={(e) => setFormData(prev => ({ ...prev, criterioMesaMmPorM: e.target.value }))}
                    placeholder="Ex: 0,200"
                    className="font-mono max-w-[200px]"
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    Limite interno (mm/m) usado no indicador <em>Critério da Mesa</em>.
                    Aplicado apenas a Mesas de Inspeção. Não substitui o EMA.
                  </p>
                </div>
              );
            })()}

            <div>
              <Label htmlFor="minimoQuantidade">Quantidade mínima (alerta)</Label>
              <Input
                id="minimoQuantidade"
                type="number"
                min={0}
                max={9999}
                value={formData.minimoQuantidade}
                onChange={(e) => setFormData(prev => ({ ...prev, minimoQuantidade: e.target.value }))}
                placeholder="Ex: 5 (0 = sem alerta)"
              />
              <p className="text-xs text-muted-foreground mt-1">
                Se a quantidade de instrumentos deste tipo ficar abaixo, um alerta será exibido.
              </p>
            </div>

            <div>
              <Label htmlFor="descricao">Descrição / Observações</Label>
              <Textarea
                id="descricao"
                value={formData.descricao}
                onChange={(e) => setFormData(prev => ({ ...prev, descricao: e.target.value }))}
                placeholder="Descrição opcional do tipo..."
                rows={2}
              />
            </div>
          </div>

          <DialogFooter className="shrink-0 sticky bottom-0 bg-background border-t px-6 py-4">
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSubmit}>
              {editingType ? 'Salvar' : 'Criar Tipo'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Import Dialog */}
      <ImportInstrumentTypesDialog
        open={isImportOpen}
        onOpenChange={setIsImportOpen}
        onSuccess={refreshTypes}
      />
    </div>
  );
}
