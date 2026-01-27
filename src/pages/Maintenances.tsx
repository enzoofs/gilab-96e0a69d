import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { getMaintenanceRecords, getInstruments } from '@/lib/storage';
import type { MaintenanceRecord } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Wrench, Pencil, CheckCircle, Package, Eye } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import EditMaintenanceDialog from '@/components/maintenance/EditMaintenanceDialog';

export default function MaintenancesPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [records, setRecords] = useState<MaintenanceRecord[]>(getMaintenanceRecords());
  const [instruments] = useState(getInstruments());

  // Filters
  const [filterStatus, setFilterStatus] = useState<string>('aberta');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterDestino, setFilterDestino] = useState<string>('all');

  // Edit dialog
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<MaintenanceRecord | null>(null);

  // Lista de destinos únicos
  const destinosDisponiveis = useMemo(() => {
    const destinos = records
      .map(r => r.destino)
      .filter((d): d is string => Boolean(d && d.trim()));
    return Array.from(new Set(destinos)).sort();
  }, [records]);

  // Ordenar: abertas primeiro, depois por data de criação
  const filteredRecords = useMemo(() => {
    return records
      .filter(record => {
        const matchStatus = filterStatus === 'all' || record.statusManutencao === filterStatus;
        const matchSearch = !searchTerm || 
          record.instrumentoCodigo.toLowerCase().includes(searchTerm.toLowerCase()) ||
          record.instrumentoDescricao.toLowerCase().includes(searchTerm.toLowerCase()) ||
          record.descricao.toLowerCase().includes(searchTerm.toLowerCase());
        const matchDestino = filterDestino === 'all' || record.destino === filterDestino;
        
        return matchStatus && matchSearch && matchDestino;
      })
      .sort((a, b) => {
        // Abertas primeiro
        if (a.statusManutencao === 'aberta' && b.statusManutencao !== 'aberta') return -1;
        if (a.statusManutencao !== 'aberta' && b.statusManutencao === 'aberta') return 1;
        // Depois por data de criação (mais recente primeiro)
        return new Date(b.dataCriacao).getTime() - new Date(a.dataCriacao).getTime();
      });
  }, [records, filterStatus, searchTerm, filterDestino]);

  const refreshRecords = () => {
    setRecords(getMaintenanceRecords());
  };

  const openEditDialog = (record: MaintenanceRecord) => {
    setSelectedRecord(record);
    setEditDialogOpen(true);
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '-';
    try {
      return format(parseISO(dateStr), 'dd/MM/yyyy', { locale: ptBR });
    } catch {
      return dateStr;
    }
  };

  const getStatusBadge = (status: 'aberta' | 'fechada') => {
    if (status === 'aberta') {
      return <Badge className="bg-amber-500/20 text-amber-700 border-amber-500/30">Em aberto</Badge>;
    }
    return <Badge className="bg-green-500/20 text-green-700 border-green-500/30">Encerrada</Badge>;
  };

  // Contadores
  const totalAbertas = records.filter(r => r.statusManutencao === 'aberta').length;
  const totalFechadas = records.filter(r => r.statusManutencao === 'fechada').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Manutenções</h1>
          <p className="text-muted-foreground">
            Gerencie as manutenções dos instrumentos
          </p>
        </div>
        <div className="flex gap-4 text-sm">
          <div className="flex items-center gap-2">
            <Badge className="bg-amber-500/20 text-amber-700">{totalAbertas}</Badge>
            <span className="text-muted-foreground">abertas</span>
          </div>
          <div className="flex items-center gap-2">
            <Badge className="bg-green-500/20 text-green-700">{totalFechadas}</Badge>
            <span className="text-muted-foreground">encerradas</span>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="card-industrial p-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <Label className="text-xs text-muted-foreground">Buscar</Label>
            <Input
              placeholder="Código, instrumento ou descrição..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Status</Label>
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger>
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                <SelectItem value="aberta">🟡 Abertas</SelectItem>
                <SelectItem value="fechada">✅ Encerradas</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Destino</Label>
            <Select value={filterDestino} onValueChange={setFilterDestino}>
              <SelectTrigger>
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                {destinosDisponiveis.map(destino => (
                  <SelectItem key={destino} value={destino}>
                    {destino}
                  </SelectItem>
                ))}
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
              <TableHead>Instrumento</TableHead>
              <TableHead>Descrição</TableHead>
              <TableHead>Destino</TableHead>
              <TableHead>Data Envio</TableHead>
              <TableHead>Data Retorno</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Usuário</TableHead>
              <TableHead className="text-right">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredRecords.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-12">
                  <Wrench className="w-12 h-12 mx-auto mb-4 text-muted-foreground/30" />
                  {filterStatus === 'aberta' ? (
                    <>
                      <p className="text-muted-foreground mb-4">Nenhuma manutenção em aberto</p>
                      <Button variant="outline" onClick={() => navigate('/instrumentos')}>
                        <Package className="w-4 h-4 mr-2" />
                        Ver instrumentos
                      </Button>
                    </>
                  ) : (
                    <p className="text-muted-foreground">Nenhuma manutenção encontrada</p>
                  )}
                </TableCell>
              </TableRow>
            ) : (
              filteredRecords.map((record) => (
                <TableRow key={record.id}>
                  <TableCell className="font-mono font-medium">{record.instrumentoCodigo}</TableCell>
                  <TableCell>{record.instrumentoDescricao}</TableCell>
                  <TableCell className="max-w-[200px] truncate" title={record.descricao}>
                    {record.descricao}
                  </TableCell>
                  <TableCell>{record.destino || '-'}</TableCell>
                  <TableCell>{formatDate(record.dataEnvio)}</TableCell>
                  <TableCell>{formatDate(record.dataRetorno)}</TableCell>
                  <TableCell>{getStatusBadge(record.statusManutencao)}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {record.usuarioSistemaNome}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex gap-1 justify-end">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => navigate(`/manutencoes/${record.id}`)}
                        title="Ver detalhes"
                      >
                        <Eye className="w-4 h-4" />
                      </Button>
                      {record.statusManutencao === 'aberta' && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openEditDialog(record)}
                          title="Editar"
                        >
                          <Pencil className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Edit Dialog */}
      <EditMaintenanceDialog
        open={editDialogOpen}
        onOpenChange={setEditDialogOpen}
        record={selectedRecord}
        userId={user?.id || ''}
        userName={user?.nome || ''}
        onSuccess={refreshRecords}
      />
    </div>
  );
}
