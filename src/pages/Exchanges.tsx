import { useState, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { getExchanges, getLocations, getUsers, getInstruments } from '@/lib/storage';
import type { Exchange, Location } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { ArrowLeftRight, ArrowDown, ArrowUp, Calendar } from 'lucide-react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import ExchangeDialog from '@/components/exchanges/ExchangeDialog';

export default function ExchangesPage() {
  const { user } = useAuth();
  const [exchanges, setExchanges] = useState<Exchange[]>(getExchanges());
  const [locations] = useState<Location[]>(getLocations().filter(l => l.ativo));
  const [isExchangeDialogOpen, setIsExchangeDialogOpen] = useState(false);

  // Filters
  const [filterLocal, setFilterLocal] = useState<string>('all');
  const [filterInstrument, setFilterInstrument] = useState<string>('');
  const [filterDateStart, setFilterDateStart] = useState<string>('');
  const [filterDateEnd, setFilterDateEnd] = useState<string>('');

  const canEdit = user?.perfil === 'admin' || user?.perfil === 'operador';

  const filteredExchanges = useMemo(() => {
    return exchanges
      .filter(exchange => {
        const matchLocal = filterLocal === 'all' || exchange.localId === filterLocal;
        const matchInstrument = !filterInstrument || 
          exchange.instrumentoSaiCodigo?.toLowerCase().includes(filterInstrument.toLowerCase()) ||
          exchange.instrumentoEntraCodigo?.toLowerCase().includes(filterInstrument.toLowerCase());
        
        const exchangeDate = new Date(exchange.dataHora);
        const matchDateStart = !filterDateStart || exchangeDate >= new Date(filterDateStart);
        const matchDateEnd = !filterDateEnd || exchangeDate <= new Date(filterDateEnd + 'T23:59:59');
        
        return matchLocal && matchInstrument && matchDateStart && matchDateEnd;
      })
      .sort((a, b) => new Date(b.dataHora ?? b.dataCriacao).getTime() - new Date(a.dataHora ?? a.dataCriacao).getTime());
  }, [exchanges, filterLocal, filterInstrument, filterDateStart, filterDateEnd]);

  const refreshExchanges = () => {
    setExchanges(getExchanges());
  };

  const formatDate = (dateString: string) => {
    return format(new Date(dateString), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });
  };

  const formatExitStatus = (status?: string) => {
    switch (status) {
      case 'disponivel': return 'Disponível';
      case 'calibracao': return 'Calibração';
      case 'manutencao': return 'Manutenção';
      case 'inativo': return 'Inativo';
      case 'descartado': return 'Descartado';
      default: return status || '-';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Histórico de Trocas</h1>
          <p className="text-muted-foreground">Registro de todas as movimentações de instrumentos</p>
        </div>
        {canEdit && (
          <Button onClick={() => setIsExchangeDialogOpen(true)}>
            <ArrowLeftRight className="w-4 h-4 mr-2" />
            Efetuar Troca
          </Button>
        )}
      </div>

      {/* Filters */}
      <div className="card-industrial p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <Label className="text-xs text-muted-foreground">Instrumento</Label>
            <Input
              placeholder="Código do instrumento..."
              value={filterInstrument}
              onChange={(e) => setFilterInstrument(e.target.value)}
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
            <Label className="text-xs text-muted-foreground">Data Início</Label>
            <Input
              type="date"
              value={filterDateStart}
              onChange={(e) => setFilterDateStart(e.target.value)}
            />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Data Fim</Label>
            <Input
              type="date"
              value={filterDateEnd}
              onChange={(e) => setFilterDateEnd(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="card-industrial">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Data/Hora</TableHead>
              <TableHead>Local</TableHead>
              <TableHead>Saiu</TableHead>
              <TableHead>Status Saída</TableHead>
              <TableHead>Entrou</TableHead>
              <TableHead>Motivo</TableHead>
              <TableHead>Operador</TableHead>
              <TableHead>Usuário (Sistema)</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredExchanges.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                  <ArrowLeftRight className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  Nenhuma troca registrada
                </TableCell>
              </TableRow>
            ) : (
              filteredExchanges.map((exchange) => (
                <TableRow key={exchange.id}>
                  <TableCell className="font-mono text-sm whitespace-nowrap">
                    {formatDate(exchange.dataHora)}
                  </TableCell>
                  <TableCell>{exchange.localNome}</TableCell>
                  <TableCell>
                    {exchange.instrumentoSaiCodigo ? (
                      <div className="flex items-center gap-2">
                        <ArrowUp className="w-4 h-4 text-destructive" />
                        <span className="font-mono">{exchange.instrumentoSaiCodigo}</span>
                      </div>
                    ) : (
                      <span className="text-muted-foreground">-</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {exchange.instrumentoSaiStatus ? (
                      <Badge variant="outline">
                        {formatExitStatus(exchange.instrumentoSaiStatus)}
                      </Badge>
                    ) : (
                      <span className="text-muted-foreground">-</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {exchange.instrumentoEntraCodigo ? (
                      <div className="flex items-center gap-2">
                        <ArrowDown className="w-4 h-4 text-success" />
                        <span className="font-mono">{exchange.instrumentoEntraCodigo}</span>
                      </div>
                    ) : (
                      <span className="text-muted-foreground">-</span>
                    )}
                  </TableCell>
                  <TableCell className="max-w-[200px] truncate" title={exchange.motivo}>
                    {exchange.motivo}
                  </TableCell>
                  <TableCell>{exchange.operador}</TableCell>
                  <TableCell className="text-muted-foreground">{exchange.usuarioSistema}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Exchange Dialog */}
      <ExchangeDialog
        open={isExchangeDialogOpen}
        onOpenChange={setIsExchangeDialogOpen}
        onSuccess={refreshExchanges}
      />
    </div>
  );
}
