import { useState, useMemo } from 'react';
import { getInstruments, getLocations, getInstrumentTypeById, getLocationById } from '@/lib/storage';
import { getCalibrationInfo, CALIBRATION_STATUS_CONFIG } from '@/lib/calibration';
import type { Instrument, Location, InstrumentStatus, ItemCategory } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Printer, ChevronDown, ChevronRight, MapPin, Package } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';

const STATUS_OPTIONS: { value: InstrumentStatus; label: string; className: string }[] = [
  { value: 'disponivel', label: 'Disponível', className: 'bg-green-500/10 text-green-700 border-green-500/30' },
  { value: 'em_uso', label: 'Em Uso', className: 'bg-blue-500/10 text-blue-700 border-blue-500/30' },
  { value: 'calibracao', label: 'Calibração', className: 'bg-amber-500/10 text-amber-700 border-amber-500/30' },
  { value: 'manutencao', label: 'Manutenção', className: 'bg-orange-500/10 text-orange-700 border-orange-500/30' },
  { value: 'inativo', label: 'Inativo', className: 'bg-gray-500/10 text-gray-700 border-gray-500/30' },
];

interface LocationGroup {
  location: Location;
  instruments: (Instrument & { calibrationInfo: ReturnType<typeof getCalibrationInfo> })[];
}

export default function InstrumentsByLocationPage() {
  const [instruments] = useState<Instrument[]>(getInstruments());
  const [locations] = useState<Location[]>(getLocations().filter(l => l.ativo));
  
  // Filters
  const [filterLocal, setFilterLocal] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterTipo, setFilterTipo] = useState<string>('all');
  const [filterCategoria, setFilterCategoria] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  
  // Expanded state for collapsibles
  const [expandedLocations, setExpandedLocations] = useState<Set<string>>(new Set());

  // Get unique instrument types
  const instrumentTypes = useMemo(() => {
    const typeIds = new Set(instruments.map(i => i.tipoInstrumentoId).filter(Boolean));
    return Array.from(typeIds).map(id => {
      const type = getInstrumentTypeById(id);
      return type ? { id: type.id, nome: type.nome } : null;
    }).filter(Boolean) as { id: string; nome: string }[];
  }, [instruments]);

  // Group instruments by location
  const locationGroups = useMemo(() => {
    const groups: LocationGroup[] = [];
    
    // Instruments with calibration info
    const instrumentsWithCalibration = instruments.map(instrument => ({
      ...instrument,
      calibrationInfo: getCalibrationInfo(instrument.id),
    }));

    // Filter instruments
    const filteredInstruments = instrumentsWithCalibration.filter(instrument => {
      const matchStatus = filterStatus === 'all' || instrument.status === filterStatus;
      const matchTipo = filterTipo === 'all' || instrument.tipoInstrumentoId === filterTipo;
      const matchCategoria = filterCategoria === 'all' || (instrument.categoriaItem || 'instrumento') === filterCategoria;
      const matchSearch = !searchTerm || 
        instrument.tag.toLowerCase().includes(searchTerm.toLowerCase()) ||
        instrument.nome.toLowerCase().includes(searchTerm.toLowerCase());
      
      return matchStatus && matchTipo && matchCategoria && matchSearch;
    });

    // Filter locations
    const filteredLocations = filterLocal === 'all' 
      ? locations 
      : locations.filter(l => l.id === filterLocal);

    // Group by location
    for (const location of filteredLocations) {
      const locationInstruments = filteredInstruments.filter(i => i.localAtualId === location.id);
      if (locationInstruments.length > 0) {
        groups.push({
          location,
          instruments: locationInstruments.sort((a, b) => a.tag.localeCompare(b.tag)),
        });
      }
    }

    // Instruments without location
    const noLocationInstruments = filteredInstruments.filter(i => !i.localAtualId);
    if (noLocationInstruments.length > 0 && filterLocal === 'all') {
      groups.push({
        location: {
          id: 'sem-local',
          nome: 'Sem local definido',
          tipo: 'setor',
          ativo: true,
          dataCriacao: '',
          dataAtualizacao: '',
        } as Location,
        instruments: noLocationInstruments.sort((a, b) => a.tag.localeCompare(b.tag)),
      });
    }

    return groups.sort((a, b) => a.location.nome.localeCompare(b.location.nome));
  }, [instruments, locations, filterLocal, filterStatus, filterTipo, filterCategoria, searchTerm]);

  // Toggle location expansion
  const toggleLocation = (locationId: string) => {
    setExpandedLocations(prev => {
      const next = new Set(prev);
      if (next.has(locationId)) {
        next.delete(locationId);
      } else {
        next.add(locationId);
      }
      return next;
    });
  };

  // Expand/collapse all
  const expandAll = () => {
    setExpandedLocations(new Set(locationGroups.map(g => g.location.id)));
  };

  const collapseAll = () => {
    setExpandedLocations(new Set());
  };

  // Get type name
  const getTypeName = (tipoId?: string) => {
    if (!tipoId) return '-';
    const tipo = getInstrumentTypeById(tipoId);
    return tipo?.nome || '-';
  };

  // Get status badge
  const getStatusBadge = (status: InstrumentStatus) => {
    const option = STATUS_OPTIONS.find(s => s.value === status);
    return (
      <Badge variant="outline" className={option?.className || ''}>
        {option?.label || status}
      </Badge>
    );
  };

  // Handle print
  const handlePrint = () => {
    // Expand all before printing
    expandAll();
    setTimeout(() => {
      window.print();
    }, 100);
  };

  // Total counts
  const totalInstruments = locationGroups.reduce((sum, g) => sum + g.instruments.length, 0);

  return (
    <div className="space-y-6 print:space-y-4">
      {/* Header - hidden when printing */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl font-bold">Instrumentos por Local</h1>
          <p className="text-muted-foreground">Mapa de instrumentos por local de instalação</p>
        </div>
        <Button onClick={handlePrint} size="lg">
          <Printer className="w-4 h-4 mr-2" />
          Imprimir
        </Button>
      </div>

      {/* Print header */}
      <div className="hidden print:block mb-6">
        <h1 className="text-xl font-bold text-center">Mapa de Instrumentos por Local</h1>
        <p className="text-center text-sm text-muted-foreground">
          Gerado em: {format(new Date(), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
        </p>
      </div>

      {/* Filters - hidden when printing */}
      <div className="card-industrial p-4 print:hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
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
                <SelectItem value="all">Todos os locais</SelectItem>
                {locations.map(location => (
                  <SelectItem key={location.id} value={location.id}>
                    {location.nome} ({location.tipo})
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
            <Label className="text-xs text-muted-foreground">Grupo</Label>
            <Select value={filterCategoria} onValueChange={setFilterCategoria}>
              <SelectTrigger>
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="instrumento">Instrumentos</SelectItem>
                <SelectItem value="balanca">Balanças</SelectItem>
                <SelectItem value="amperimetro">Amperímetros</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-end gap-2">
            <Button variant="outline" size="sm" onClick={expandAll}>
              Expandir
            </Button>
            <Button variant="outline" size="sm" onClick={collapseAll}>
              Recolher
            </Button>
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
                            {group.location.tipo === 'maquina' ? 'Máquina' : group.location.tipo === 'pessoa' ? 'Pessoa' : 'Setor'} • {group.instruments.length} instrumento(s)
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
                                <TableCell className="font-mono font-medium">
                                  {instrument.tag}
                                </TableCell>
                                <TableCell className="max-w-[200px] truncate print:max-w-none print:whitespace-normal">
                                  {instrument.nome}
                                </TableCell>
                                <TableCell className="hidden md:table-cell print:table-cell">
                                  {getTypeName(instrument.tipoInstrumentoId)}
                                </TableCell>
                                <TableCell className="hidden lg:table-cell print:table-cell">
                                  {instrument.faixa || '-'}
                                </TableCell>
                                <TableCell>
                                  {getStatusBadge(instrument.status)}
                                </TableCell>
                                <TableCell className="hidden md:table-cell print:table-cell">
                                  <Badge 
                                    variant="outline" 
                                    className={calibConfig.className}
                                  >
                                    {calibConfig.label}
                                  </Badge>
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
                  </CardContent>
                </CollapsibleContent>
              </Collapsible>
            </Card>
          ))
        )}
      </div>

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
          
          /* Hide sidebar and header */
          aside, header, nav, .print\\:hidden {
            display: none !important;
          }
          
          /* Ensure main content fills page */
          main {
            padding: 0 !important;
            margin: 0 !important;
          }
          
          /* Make sure cards don't break across pages */
          .print\\:break-inside-avoid {
            break-inside: avoid;
            page-break-inside: avoid;
          }
          
          /* Force content to show */
          [data-state="closed"] > [data-collapsible-content] {
            display: block !important;
            height: auto !important;
            overflow: visible !important;
          }
          
          /* Smaller text for print */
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
