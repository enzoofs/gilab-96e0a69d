import { useState, useMemo } from 'react';
import { getInstrumentTypes, getInstruments } from '@/lib/storage';
import type { InstrumentType, Instrument, InstrumentCategory, ItemCategory } from '@/types';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { AlertCircle, Package, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getStatusBadgeProps } from '@/lib/instrumentStatus';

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

type SortField = 'nome' | 'quantidade';
type SortDirection = 'asc' | 'desc';

interface TypeCountData {
  tipo: InstrumentType;
  total: number;
  porStatus: {
    disponivel: number;
    em_uso: number;
    calibracao: number;
    manutencao: number;
    inativo: number;
  };
  minimoConfigured: number;
  alertaBaixo: boolean;
}

export default function InstrumentCountPage() {
  const [types] = useState<InstrumentType[]>(getInstrumentTypes().filter(t => t.ativo));
  const [instruments] = useState<Instrument[]>(getInstruments());
  
  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategoria, setFilterCategoria] = useState<string>('all');
  const [filterGrupo, setFilterGrupo] = useState<string>('all');
  
  // Sorting
  const [sortField, setSortField] = useState<SortField>('quantidade');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  // Calcula contagem por tipo
  const countData = useMemo<TypeCountData[]>(() => {
    return types.map(tipo => {
      const instrumentosDoTipo = instruments.filter(i => {
        const matchTipo = i.tipoInstrumentoId === tipo.id;
        const matchGrupo = filterGrupo === 'all' || (i.categoriaItem || 'instrumento') === filterGrupo;
        return matchTipo && matchGrupo;
      });
      
      const porStatus = {
        disponivel: instrumentosDoTipo.filter(i => i.status === 'disponivel').length,
        em_uso: instrumentosDoTipo.filter(i => i.status === 'em_uso').length,
        calibracao: instrumentosDoTipo.filter(i => i.status === 'calibracao').length,
        manutencao: instrumentosDoTipo.filter(i => i.status === 'manutencao').length,
        inativo: instrumentosDoTipo.filter(i => i.status === 'inativo').length,
      };
      
      const total = instrumentosDoTipo.length;
      const minimoConfigured = (tipo as any).minimoQuantidade || 0;
      const alertaBaixo = minimoConfigured > 0 && total < minimoConfigured;
      
      return {
        tipo,
        total,
        porStatus,
        minimoConfigured,
        alertaBaixo,
      };
    });
  }, [types, instruments, filterGrupo]);

  // Instrumentos sem tipo
  const semTipo = useMemo(() => {
    return instruments.filter(i => {
      const matchGrupo = filterGrupo === 'all' || (i.categoriaItem || 'instrumento') === filterGrupo;
      return matchGrupo && (!i.tipoInstrumentoId || !types.find(t => t.id === i.tipoInstrumentoId));
    });
  }, [instruments, types, filterGrupo]);
  

  // Filtered and sorted data
  const filteredData = useMemo(() => {
    let result = countData.filter(item => {
      const matchCategoria = filterCategoria === 'all' || item.tipo.categoria === filterCategoria;
      const matchSearch = !searchTerm || 
        item.tipo.nome.toLowerCase().includes(searchTerm.toLowerCase());
      return matchCategoria && matchSearch;
    });

    // Sort
    result.sort((a, b) => {
      let comparison = 0;
      if (sortField === 'nome') {
        comparison = a.tipo.nome.localeCompare(b.tipo.nome);
      } else {
        comparison = a.total - b.total;
      }
      return sortDirection === 'asc' ? comparison : -comparison;
    });

    return result;
  }, [countData, filterCategoria, searchTerm, sortField, sortDirection]);

  const getCategoryLabel = (categoria: InstrumentCategory) => {
    return CATEGORIES.find(c => c.value === categoria)?.label || categoria;
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection(field === 'quantidade' ? 'asc' : 'asc');
    }
  };

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return <ArrowUpDown className="w-4 h-4 ml-1 opacity-50" />;
    return sortDirection === 'asc' 
      ? <ArrowUp className="w-4 h-4 ml-1" /> 
      : <ArrowDown className="w-4 h-4 ml-1" />;
  };

  // Totais
  const totals = useMemo(() => ({
    tipos: filteredData.length,
    instrumentos: filteredData.reduce((sum, d) => sum + d.total, 0),
    alertas: filteredData.filter(d => d.alertaBaixo).length,
  }), [filteredData]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold">Contagem por Tipo</h1>
        <p className="text-muted-foreground">Instrumentos agrupados por tipo de instrumento</p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card-industrial p-4">
          <div className="text-sm text-muted-foreground">Tipos cadastrados</div>
          <div className="text-2xl font-bold">{totals.tipos}</div>
        </div>
        <div className="card-industrial p-4">
          <div className="text-sm text-muted-foreground">Total de instrumentos</div>
          <div className="text-2xl font-bold">{totals.instrumentos}</div>
        </div>
        <div className="card-industrial p-4">
          <div className="text-sm text-muted-foreground">Alertas de estoque</div>
          <div className="text-2xl font-bold text-orange-600 dark:text-orange-400">
            {totals.alertas > 0 ? totals.alertas : '—'}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="card-industrial p-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <Label className="text-xs text-muted-foreground">Buscar tipo</Label>
            <Input
              placeholder="Nome do tipo..."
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
          <div>
            <Label className="text-xs text-muted-foreground">Grupo</Label>
            <Select value={filterGrupo} onValueChange={setFilterGrupo}>
              <SelectTrigger>
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="instrumento">Instrumentos</SelectItem>
                <SelectItem value="balanca">Balanças</SelectItem>
                <SelectItem value="amperimetro">Amperímetros</SelectItem>
                <SelectItem value="maquina">Máquinas</SelectItem>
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
              <TableHead>
                <Button 
                  variant="ghost" 
                  size="sm" 
                  className="h-auto p-0 font-medium hover:bg-transparent"
                  onClick={() => toggleSort('nome')}
                >
                  Tipo
                  <SortIcon field="nome" />
                </Button>
              </TableHead>
              <TableHead>Categoria</TableHead>
              <TableHead>
                <Button 
                  variant="ghost" 
                  size="sm" 
                  className="h-auto p-0 font-medium hover:bg-transparent"
                  onClick={() => toggleSort('quantidade')}
                >
                  Quantidade
                  <SortIcon field="quantidade" />
                </Button>
              </TableHead>
              <TableHead>Disponíveis</TableHead>
              <TableHead>Em Uso</TableHead>
              <TableHead>Manutenção</TableHead>
              <TableHead>Mínimo</TableHead>
              <TableHead>Alerta</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredData.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                  <Package className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  Nenhum tipo encontrado
                </TableCell>
              </TableRow>
            ) : (
              filteredData.map((item) => (
                <TableRow key={item.tipo.id} className={item.alertaBaixo ? 'bg-orange-500/5' : ''}>
                  <TableCell className="font-medium">{item.tipo.nome}</TableCell>
                  <TableCell>
                    <Badge variant="outline">
                      {getCategoryLabel(item.tipo.categoria)}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <span className="font-mono font-bold text-lg">
                      {item.total}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Badge className={getStatusBadgeProps('disponivel').className}>
                      {item.porStatus.disponivel}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge className={getStatusBadgeProps('em_uso').className}>
                      {item.porStatus.em_uso}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge className={getStatusBadgeProps('manutencao').className}>
                      {item.porStatus.manutencao}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {item.minimoConfigured > 0 ? (
                      <span className="font-mono">{item.minimoConfigured}</span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {item.alertaBaixo ? (
                      <Badge className="bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30">
                        <AlertCircle className="w-3 h-3 mr-1" />
                        Baixo
                      </Badge>
                    ) : (
                      <span className="text-emerald-600 dark:text-emerald-400">OK</span>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Sem tipo */}
      {semTipo.length > 0 && (
        <div className="card-industrial p-4">
          <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
            <AlertCircle className="w-5 h-5" />
            <span className="font-medium">
              {semTipo.length} instrumento(s) sem tipo vinculado
            </span>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Esses instrumentos não aparecem na contagem acima. Vincule-os a um tipo para controle adequado.
          </p>
        </div>
      )}
    </div>
  );
}
