import { useState, useMemo, useEffect } from 'react';
import { naturalCompare } from '@/lib/utils';
import { getInstruments, getLocations, getInstrumentTypeById, getLocationById } from '@/lib/storage';
import { getCalibrationInfo, CALIBRATION_STATUS_CONFIG } from '@/lib/calibration';
import type { Instrument, Location, InstrumentStatus, ItemCategory, LocationType } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Printer, ChevronDown, ChevronRight, MapPin, Package, Filter, Search } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';

const STATUS_OPTIONS: { value: InstrumentStatus; label: string; className: string }[] = [
  { value: 'disponivel', label: 'Disponível', className: 'bg-green-500/10 text-green-700 border-green-500/30' },
  { value: 'em_uso', label: 'Em Uso', className: 'bg-blue-500/10 text-blue-700 border-blue-500/30' },
  { value: 'calibracao', label: 'Calibração', className: 'bg-amber-500/10 text-amber-700 border-amber-500/30' },
  { value: 'manutencao', label: 'Manutenção', className: 'bg-orange-500/10 text-orange-700 border-orange-500/30' },
  { value: 'inativo', label: 'Inativo', className: 'bg-gray-500/10 text-gray-700 border-gray-500/30' },
];

const LOCATION_TYPE_LABELS: Record<LocationType, string> = {
  maquina: 'Máquina',
  setor: 'Setor',
  pessoa: 'Pessoa',
};

interface LocationGroup {
  location: Location;
  instruments: (Instrument & { calibrationInfo: ReturnType<typeof getCalibrationInfo> })[];
}

// localStorage keys for persistence
const STORAGE_PRINT_TYPE_FILTER = 'app_print_locais_filtro';
const STORAGE_PRINT_SELECTED = 'app_print_locais_selecionados';
const STORAGE_PRINT_HIDE_EMPTY = 'app_print_locais_ocultar_vazios';

export default function InstrumentsByLocationPage() {
  const [instruments] = useState<Instrument[]>(getInstruments().filter(i => !i.oculto));
  const [locations] = useState<Location[]>(getLocations().filter(l => l.ativo));
  
  // Filters
  const [filterLocal, setFilterLocal] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterTipo, setFilterTipo] = useState<string>('all');
  const [filterCategoria, setFilterCategoria] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  
  // Location type filter (default: maquina)
  const [locationTypeFilter, setLocationTypeFilter] = useState<string>(() => {
    return localStorage.getItem(STORAGE_PRINT_TYPE_FILTER) || 'maquina';
  });
  
  // Hide empty locations
  const [hideEmptyLocations, setHideEmptyLocations] = useState<boolean>(() => {
    return localStorage.getItem(STORAGE_PRINT_HIDE_EMPTY) === 'true';
  });
  
  // Selected locations for printing
  const [selectedLocationIds, setSelectedLocationIds] = useState<Set<string>>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_PRINT_SELECTED);
      return stored ? new Set(JSON.parse(stored)) : new Set<string>();
    } catch { return new Set<string>(); }
  });
  
  // Selection dialog
  const [isSelectDialogOpen, setIsSelectDialogOpen] = useState(false);
  const [selectSearchTerm, setSelectSearchTerm] = useState('');
  
  // Expanded state for collapsibles
  const [expandedLocations, setExpandedLocations] = useState<Set<string>>(new Set());

  // Persist filters
  useEffect(() => {
    localStorage.setItem(STORAGE_PRINT_TYPE_FILTER, locationTypeFilter);
  }, [locationTypeFilter]);
  
  useEffect(() => {
    localStorage.setItem(STORAGE_PRINT_HIDE_EMPTY, String(hideEmptyLocations));
  }, [hideEmptyLocations]);
  
  useEffect(() => {
    localStorage.setItem(STORAGE_PRINT_SELECTED, JSON.stringify(Array.from(selectedLocationIds)));
  }, [selectedLocationIds]);

  // Get unique instrument types
  const instrumentTypes = useMemo(() => {
    const typeIds = new Set(instruments.map(i => i.tipoInstrumentoId).filter(Boolean));
    return Array.from(typeIds).map(id => {
      const type = getInstrumentTypeById(id);
      return type ? { id: type.id, nome: type.nome } : null;
    }).filter(Boolean) as { id: string; nome: string }[];
  }, [instruments]);

  // Locations filtered by type
  const typeFilteredLocations = useMemo(() => {
    if (locationTypeFilter === 'all') return locations;
    return locations.filter(l => l.tipo === locationTypeFilter);
  }, [locations, locationTypeFilter]);

  // Locations available in select dialog (filtered by type)
  const selectableLocations = useMemo(() => {
    let filtered = typeFilteredLocations;
    if (selectSearchTerm) {
      filtered = filtered.filter(l => l.nome.toLowerCase().includes(selectSearchTerm.toLowerCase()));
    }
    return filtered.sort((a, b) => a.nome.localeCompare(b.nome));
  }, [typeFilteredLocations, selectSearchTerm]);

  // Instrument count per location (for the selection dialog)
  const instrumentCountByLocation = useMemo(() => {
    const map = new Map<string, number>();
    for (const inst of instruments) {
      if (inst.localAtualId) {
        map.set(inst.localAtualId, (map.get(inst.localAtualId) || 0) + 1);
      }
    }
    return map;
  }, [instruments]);

  // Group instruments by location
  const locationGroups = useMemo(() => {
    const groups: LocationGroup[] = [];
    
    const instrumentsWithCalibration = instruments.map(instrument => ({
      ...instrument,
      calibrationInfo: getCalibrationInfo(instrument.id),
    }));

    const filteredInstruments = instrumentsWithCalibration.filter(instrument => {
      const matchStatus = filterStatus === 'all' || instrument.status === filterStatus;
      const matchTipo = filterTipo === 'all' || instrument.tipoInstrumentoId === filterTipo;
      const matchCategoria = filterCategoria === 'all' || (instrument.categoriaItem || 'instrumento') === filterCategoria;
      const matchSearch = !searchTerm || 
        instrument.tag.toLowerCase().includes(searchTerm.toLowerCase()) ||
        instrument.nome.toLowerCase().includes(searchTerm.toLowerCase());
      
      return matchStatus && matchTipo && matchCategoria && matchSearch;
    });

    // Determine which locations to show
    let visibleLocations = filterLocal === 'all' ? typeFilteredLocations : typeFilteredLocations.filter(l => l.id === filterLocal);
    
    // If there's a selection, use only selected locations (that are also in the type filter)
    if (selectedLocationIds.size > 0) {
      visibleLocations = visibleLocations.filter(l => selectedLocationIds.has(l.id));
    }

    for (const location of visibleLocations) {
      const locationInstruments = filteredInstruments.filter(i => i.localAtualId === location.id);
      if (hideEmptyLocations && locationInstruments.length === 0) continue;
      groups.push({
        location,
        instruments: locationInstruments.sort((a, b) => naturalCompare(a.tag, b.tag)),
      });
    }

    // Instruments without location (only when showing all)
    if (filterLocal === 'all' && locationTypeFilter === 'all' && selectedLocationIds.size === 0) {
      const noLocationInstruments = filteredInstruments.filter(i => !i.localAtualId);
      if (noLocationInstruments.length > 0) {
        groups.push({
          location: {
            id: 'sem-local',
            nome: 'Sem local definido',
            tipo: 'setor',
            ativo: true,
            dataCriacao: '',
            dataAtualizacao: '',
          } as Location,
          instruments: noLocationInstruments.sort((a, b) => naturalCompare(a.tag, b.tag)),
        });
      }
    }

    return groups.sort((a, b) => a.location.nome.localeCompare(b.location.nome));
  }, [instruments, locations, typeFilteredLocations, filterLocal, filterStatus, filterTipo, filterCategoria, searchTerm, locationTypeFilter, selectedLocationIds, hideEmptyLocations]);

  const toggleLocation = (locationId: string) => {
    setExpandedLocations(prev => {
      const next = new Set(prev);
      if (next.has(locationId)) next.delete(locationId);
      else next.add(locationId);
      return next;
    });
  };

  const expandAll = () => setExpandedLocations(new Set(locationGroups.map(g => g.location.id)));
  const collapseAll = () => setExpandedLocations(new Set());

  const getTypeName = (tipoId?: string) => {
    if (!tipoId) return '-';
    const tipo = getInstrumentTypeById(tipoId);
    return tipo?.nome || '-';
  };

  const getStatusBadge = (status: InstrumentStatus) => {
    const option = STATUS_OPTIONS.find(s => s.value === status);
    return <Badge variant="outline" className={option?.className || ''}>{option?.label || status}</Badge>;
  };

  const handlePrint = () => {
    expandAll();
    setTimeout(() => window.print(), 100);
  };

  // Print summary text
  const printSummary = useMemo(() => {
    const typeLabel = locationTypeFilter === 'all' ? 'Todos' : LOCATION_TYPE_LABELS[locationTypeFilter as LocationType] || locationTypeFilter;
    const selectionLabel = selectedLocationIds.size > 0 ? `${selectedLocationIds.size} selecionado(s)` : 'todos';
    return `${typeLabel} | Locais: ${selectionLabel}`;
  }, [locationTypeFilter, selectedLocationIds]);

  // Selection dialog handlers
  const toggleSelectLocation = (id: string) => {
    setSelectedLocationIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllVisible = () => {
    setSelectedLocationIds(prev => {
      const next = new Set(prev);
      for (const l of selectableLocations) next.add(l.id);
      return next;
    });
  };

  const clearSelection = () => setSelectedLocationIds(new Set());

  const totalInstruments = locationGroups.reduce((sum, g) => sum + g.instruments.length, 0);

  return (
    <div className="space-y-6 print:space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl font-bold">Instrumentos por Local</h1>
          <p className="text-muted-foreground">Mapa de instrumentos por local de instalação</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setIsSelectDialogOpen(true)}>
            <Filter className="w-4 h-4 mr-2" />
            Selecionar locais
          </Button>
          <Button onClick={handlePrint} size="lg">
            <Printer className="w-4 h-4 mr-2" />
            Imprimir
          </Button>
        </div>
      </div>

      {/* Print header */}
      <div className="hidden print:block mb-6">
        <h1 className="text-xl font-bold text-center">Mapa de Instrumentos por Local</h1>
        <p className="text-center text-sm text-muted-foreground">
          Gerado em: {format(new Date(), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
        </p>
      </div>

      {/* Location Type Filter + Options */}
      <div className="card-industrial p-4 print:hidden space-y-4">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Tipo de local</Label>
            <RadioGroup value={locationTypeFilter} onValueChange={setLocationTypeFilter} className="flex gap-4">
              <div className="flex items-center gap-1.5">
                <RadioGroupItem value="maquina" id="tipo-maquina" />
                <Label htmlFor="tipo-maquina" className="text-sm cursor-pointer">Máquinas</Label>
              </div>
              <div className="flex items-center gap-1.5">
                <RadioGroupItem value="setor" id="tipo-setor" />
                <Label htmlFor="tipo-setor" className="text-sm cursor-pointer">Setores</Label>
              </div>
              <div className="flex items-center gap-1.5">
                <RadioGroupItem value="pessoa" id="tipo-pessoa" />
                <Label htmlFor="tipo-pessoa" className="text-sm cursor-pointer">Pessoas</Label>
              </div>
              <div className="flex items-center gap-1.5">
                <RadioGroupItem value="all" id="tipo-all" />
                <Label htmlFor="tipo-all" className="text-sm cursor-pointer">Todos</Label>
              </div>
            </RadioGroup>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <Checkbox 
              id="hide-empty" 
              checked={hideEmptyLocations} 
              onCheckedChange={(checked) => setHideEmptyLocations(checked === true)} 
            />
            <Label htmlFor="hide-empty" className="text-sm cursor-pointer">Ocultar locais sem itens</Label>
          </div>
        </div>

        {/* Print summary */}
        <div className="text-xs text-muted-foreground">
          Impressão: {printSummary}
        </div>
      </div>

      {/* Filters */}
      <div className="card-industrial p-4 print:hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div>
            <Label className="text-xs text-muted-foreground">Buscar</Label>
            <Input placeholder="Código ou nome..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Local</Label>
            <Select value={filterLocal} onValueChange={setFilterLocal}>
              <SelectTrigger><SelectValue placeholder="Todos" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os locais</SelectItem>
                {typeFilteredLocations.map(location => (
                  <SelectItem key={location.id} value={location.id}>
                    {location.nome} ({LOCATION_TYPE_LABELS[location.tipo] || location.tipo})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Status</Label>
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger><SelectValue placeholder="Todos" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                {STATUS_OPTIONS.map(status => (
                  <SelectItem key={status.value} value={status.value}>{status.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Tipo</Label>
            <Select value={filterTipo} onValueChange={setFilterTipo}>
              <SelectTrigger><SelectValue placeholder="Todos" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                {instrumentTypes.map(tipo => (
                  <SelectItem key={tipo.id} value={tipo.id}>{tipo.nome}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Grupo</Label>
            <Select value={filterCategoria} onValueChange={setFilterCategoria}>
              <SelectTrigger><SelectValue placeholder="Todos" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="instrumento">Instrumentos</SelectItem>
                <SelectItem value="balanca">Balanças</SelectItem>
                <SelectItem value="amperimetro">Amperímetros</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-end gap-2">
            <Button variant="outline" size="sm" onClick={expandAll}>Expandir</Button>
            <Button variant="outline" size="sm" onClick={collapseAll}>Recolher</Button>
          </div>
        </div>
      </div>

      {/* Summary */}
      <div className="flex gap-4 text-sm print:text-xs">
        <span className="flex items-center gap-1">
          <MapPin className="w-4 h-4 text-muted-foreground" />
          <strong>{locationGroups.length}</strong> local(is)
        </span>
        <span className="flex items-center gap-1">
          <Package className="w-4 h-4 text-muted-foreground" />
          <strong>{totalInstruments}</strong> instrumento(s)
        </span>
      </div>

      {/* Location Groups */}
      <div className="space-y-4 print:space-y-6">
        {locationGroups.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-muted-foreground">
              Nenhum instrumento encontrado com os filtros aplicados.
            </CardContent>
          </Card>
        ) : (
          locationGroups.map((group) => (
            <Card key={group.location.id} className="print:break-inside-avoid">
              <Collapsible 
                open={expandedLocations.has(group.location.id)} 
                onOpenChange={() => toggleLocation(group.location.id)}
              >
                <CollapsibleTrigger asChild>
                  <CardHeader className="cursor-pointer hover:bg-muted/50 print:cursor-default print:bg-muted/30">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="print:hidden">
                          {expandedLocations.has(group.location.id) ? (
                            <ChevronDown className="w-5 h-5 text-muted-foreground" />
                          ) : (
                            <ChevronRight className="w-5 h-5 text-muted-foreground" />
                          )}
                        </div>
                        <div>
                          <CardTitle className="text-lg flex items-center gap-2">
                            <MapPin className="w-4 h-4" />
                            {group.location.nome}
                          </CardTitle>
                          <p className="text-sm text-muted-foreground mt-1">
                            {LOCATION_TYPE_LABELS[group.location.tipo] || group.location.tipo} • {group.instruments.length} instrumento(s)
                          </p>
                        </div>
                      </div>
                      <Badge variant="secondary" className="print:hidden">
                        {group.instruments.length}
                      </Badge>
                    </div>
                  </CardHeader>
                </CollapsibleTrigger>
                <CollapsibleContent className="print:!block">
                  <CardContent className="pt-0">
                    {group.instruments.length === 0 ? (
                      <p className="text-sm text-muted-foreground italic py-4">Nenhum item neste local.</p>
                    ) : (
                      <div className="border rounded-md overflow-hidden">
                        <Table>
                          <TableHeader>
                            <TableRow className="bg-muted/50">
                              <TableHead className="w-[100px]">Código</TableHead>
                              <TableHead>Nome</TableHead>
                              <TableHead className="hidden md:table-cell">Tipo</TableHead>
                              <TableHead className="hidden lg:table-cell">Faixa</TableHead>
                              <TableHead>Status</TableHead>
                              <TableHead className="hidden md:table-cell">Calibração</TableHead>
                              <TableHead className="hidden lg:table-cell">Vencimento</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {group.instruments.map((instrument) => {
                              const calibConfig = CALIBRATION_STATUS_CONFIG[instrument.calibrationInfo.status];
                              return (
                                <TableRow key={instrument.id}>
                                  <TableCell className="font-mono font-medium">{instrument.tag}</TableCell>
                                  <TableCell className="max-w-[200px] truncate print:max-w-none print:whitespace-normal">{instrument.nome}</TableCell>
                                  <TableCell className="hidden md:table-cell print:table-cell">{getTypeName(instrument.tipoInstrumentoId)}</TableCell>
                                  <TableCell className="hidden lg:table-cell print:table-cell">{instrument.faixa || '-'}</TableCell>
                                  <TableCell>{getStatusBadge(instrument.status)}</TableCell>
                                  <TableCell className="hidden md:table-cell print:table-cell">
                                    <Badge variant="outline" className={calibConfig.className}>{calibConfig.label}</Badge>
                                  </TableCell>
                                  <TableCell className="hidden lg:table-cell print:table-cell text-xs">
                                    {instrument.calibrationInfo.dataVencimento 
                                      ? format(parseISO(instrument.calibrationInfo.dataVencimento), 'dd/MM/yyyy', { locale: ptBR })
                                      : '-'
                                    }
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                  </CardContent>
                </CollapsibleContent>
              </Collapsible>
            </Card>
          ))
        )}
      </div>

      {/* Selection Dialog */}
      <Dialog open={isSelectDialogOpen} onOpenChange={setIsSelectDialogOpen}>
        <DialogContent className="max-w-md flex flex-col max-h-[85vh]">
          <DialogHeader>
            <DialogTitle>Selecionar locais para impressão</DialogTitle>
          </DialogHeader>
          
          <div className="flex items-center gap-2">
            <Search className="w-4 h-4 text-muted-foreground" />
            <Input 
              placeholder="Buscar local..." 
              value={selectSearchTerm} 
              onChange={(e) => setSelectSearchTerm(e.target.value)}
              className="flex-1"
            />
          </div>
          
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">
              Selecionados: <strong>{selectedLocationIds.size}</strong>
            </span>
            <div className="flex gap-2">
              <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={selectAllVisible}>
                Selecionar todos
              </Button>
              <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={clearSelection}>
                Limpar seleção
              </Button>
            </div>
          </div>
          
          <div className="flex-1 overflow-y-auto border rounded-md divide-y max-h-[50vh]">
            {selectableLocations.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">Nenhum local encontrado.</p>
            ) : (
              selectableLocations.map(location => {
                const count = instrumentCountByLocation.get(location.id) || 0;
                return (
                  <label key={location.id} className="flex items-center gap-3 px-3 py-2 hover:bg-muted/50 cursor-pointer">
                    <Checkbox 
                      checked={selectedLocationIds.has(location.id)} 
                      onCheckedChange={() => toggleSelectLocation(location.id)} 
                    />
                    <div className="flex-1 min-w-0">
                      <span className="text-sm truncate block">{location.nome}</span>
                      <span className="text-xs text-muted-foreground">
                        {LOCATION_TYPE_LABELS[location.tipo] || location.tipo} • {count} item(ns)
                      </span>
                    </div>
                  </label>
                );
              })
            )}
          </div>
          
          <DialogFooter className="sticky bottom-0 bg-background pt-2">
            <Button variant="outline" onClick={() => setIsSelectDialogOpen(false)}>Cancelar</Button>
            <Button onClick={() => setIsSelectDialogOpen(false)}>Aplicar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Print styles */}
      <style>{`
        @media print {
          @page {
            size: A4 landscape;
            margin: 1cm;
          }
          body {
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          aside, header, nav, .print\\:hidden {
            display: none !important;
          }
          main {
            padding: 0 !important;
            margin: 0 !important;
          }
          .print\\:break-inside-avoid {
            break-inside: avoid;
            page-break-inside: avoid;
          }
          [data-state="closed"] > [data-collapsible-content] {
            display: block !important;
            height: auto !important;
            overflow: visible !important;
          }
          table {
            font-size: 10px;
          }
          th, td {
            padding: 4px 8px !important;
          }
        }
      `}</style>
    </div>
  );
}
