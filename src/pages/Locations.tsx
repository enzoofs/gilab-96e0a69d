import { useState, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { getLocations, addLocation, updateLocation, generateId, addLog } from '@/lib/storage';
import type { Location, LocationType } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { Plus, Pencil, MapPin, Building2, Cog, User } from 'lucide-react';

export default function LocationsPage() {
  const { user } = useAuth();
  const [locations, setLocations] = useState<Location[]>(getLocations());
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingLocation, setEditingLocation] = useState<Location | null>(null);
  const [filterTipo, setFilterTipo] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Form state
  const [formData, setFormData] = useState({
    nome: '',
    tipo: 'maquina' as LocationType,
    descricao: '',
  });

  const canEdit = user?.perfil === 'admin' || user?.perfil === 'operador';

  const filteredLocations = useMemo(() => {
    return locations.filter(location => {
      const matchTipo = filterTipo === 'all' || location.tipo === filterTipo;
      const matchStatus = filterStatus === 'all' || 
        (filterStatus === 'ativo' && location.ativo) ||
        (filterStatus === 'inativo' && !location.ativo);
      const matchSearch = !searchTerm || 
        location.nome.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (location.descricao?.toLowerCase().includes(searchTerm.toLowerCase()));
      
      return matchTipo && matchStatus && matchSearch;
    });
  }, [locations, filterTipo, filterStatus, searchTerm]);

  const refreshLocations = () => {
    setLocations(getLocations());
  };

  const openCreateDialog = () => {
    setEditingLocation(null);
    setFormData({ nome: '', tipo: 'maquina', descricao: '' });
    setIsDialogOpen(true);
  };

  const openEditDialog = (location: Location) => {
    setEditingLocation(location);
    setFormData({
      nome: location.nome,
      tipo: location.tipo,
      descricao: location.descricao || '',
    });
    setIsDialogOpen(true);
  };

  const handleSubmit = () => {
    if (!formData.nome.trim()) {
      toast.error('Nome do local é obrigatório');
      return;
    }

    const now = new Date().toISOString();

    if (editingLocation) {
      // Editar
      updateLocation(editingLocation.id, {
        nome: formData.nome.trim(),
        tipo: formData.tipo,
        descricao: formData.descricao.trim() || undefined,
      });
      addLog('local_editado', `Local "${formData.nome}" editado`, user?.nome || '', user?.id || '');
      toast.success('Local atualizado com sucesso!');
    } else {
      // Criar
      const newLocation: Location = {
        id: generateId(),
        nome: formData.nome.trim(),
        tipo: formData.tipo,
        descricao: formData.descricao.trim() || undefined,
        ativo: true,
        dataCriacao: now,
        dataAtualizacao: now,
      };
      addLocation(newLocation);
      addLog('local_criado', `Local "${formData.nome}" criado`, user?.nome || '', user?.id || '');
      toast.success('Local criado com sucesso!');
    }

    setIsDialogOpen(false);
    refreshLocations();
  };

  const toggleLocationStatus = (location: Location) => {
    const newStatus = !location.ativo;
    updateLocation(location.id, { ativo: newStatus });
    addLog(
      'local_desativado',
      `Local "${location.nome}" ${newStatus ? 'ativado' : 'desativado'}`,
      user?.nome || '',
      user?.id || ''
    );
    toast.success(`Local ${newStatus ? 'ativado' : 'desativado'} com sucesso!`);
    refreshLocations();
  };

  const getTipoIcon = (tipo: LocationType) => {
    switch (tipo) {
      case 'maquina': return <Cog className="w-4 h-4" />;
      case 'setor': return <Building2 className="w-4 h-4" />;
      case 'pessoa': return <User className="w-4 h-4" />;
      default: return <MapPin className="w-4 h-4" />;
    }
  };

  const getTipoLabel = (tipo: LocationType) => {
    switch (tipo) {
      case 'maquina': return 'Máquina';
      case 'setor': return 'Setor';
      case 'pessoa': return 'Pessoa';
      default: return tipo;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Locais</h1>
          <p className="text-muted-foreground">Gerencie os locais e máquinas do sistema</p>
        </div>
        {canEdit && (
          <Button onClick={openCreateDialog}>
            <Plus className="w-4 h-4 mr-2" />
            Novo Local
          </Button>
        )}
      </div>

      {/* Filters */}
      <div className="card-industrial p-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <Label className="text-xs text-muted-foreground">Buscar</Label>
            <Input
              placeholder="Nome ou descrição..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Tipo</Label>
            <Select value={filterTipo} onValueChange={setFilterTipo}>
              <SelectTrigger>
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="maquina">Máquina</SelectItem>
                <SelectItem value="setor">Setor</SelectItem>
                <SelectItem value="pessoa">Pessoa</SelectItem>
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
                <SelectItem value="ativo">Ativos</SelectItem>
                <SelectItem value="inativo">Inativos</SelectItem>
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
              <TableHead>Tipo</TableHead>
              <TableHead>Descrição</TableHead>
              <TableHead>Status</TableHead>
              {canEdit && <TableHead className="text-right">Ações</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredLocations.length === 0 ? (
              <TableRow>
                <TableCell colSpan={canEdit ? 5 : 4} className="text-center py-8 text-muted-foreground">
                  <MapPin className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  Nenhum local encontrado
                </TableCell>
              </TableRow>
            ) : (
              filteredLocations.map((location) => (
                <TableRow key={location.id}>
                  <TableCell className="font-medium">{location.nome}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      {getTipoIcon(location.tipo)}
                      <span>{getTipoLabel(location.tipo)}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {location.descricao || '-'}
                  </TableCell>
                  <TableCell>
                    <Badge variant={location.ativo ? 'default' : 'secondary'}>
                      {location.ativo ? 'Ativo' : 'Inativo'}
                    </Badge>
                  </TableCell>
                  {canEdit && (
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEditDialog(location)}
                        >
                          <Pencil className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => toggleLocationStatus(location)}
                        >
                          {location.ativo ? 'Desativar' : 'Ativar'}
                        </Button>
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Create/Edit Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingLocation ? 'Editar Local' : 'Novo Local'}
            </DialogTitle>
            <DialogDescription>
              {editingLocation 
                ? 'Atualize as informações do local'
                : 'Preencha as informações para criar um novo local'
              }
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div>
              <Label htmlFor="nome">Nome *</Label>
              <Input
                id="nome"
                value={formData.nome}
                onChange={(e) => setFormData(prev => ({ ...prev, nome: e.target.value }))}
                placeholder="Ex: Torno CNC 01"
              />
            </div>

            <div>
              <Label htmlFor="tipo">Tipo *</Label>
              <Select
                value={formData.tipo}
                onValueChange={(value: LocationType) => setFormData(prev => ({ ...prev, tipo: value }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="maquina">
                    <div className="flex items-center gap-2">
                      <Cog className="w-4 h-4" />
                      Máquina
                    </div>
                  </SelectItem>
                  <SelectItem value="setor">
                    <div className="flex items-center gap-2">
                      <Building2 className="w-4 h-4" />
                      Setor
                    </div>
                  </SelectItem>
                  <SelectItem value="pessoa">
                    <div className="flex items-center gap-2">
                      <User className="w-4 h-4" />
                      Pessoa
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="descricao">Descrição</Label>
              <Textarea
                id="descricao"
                value={formData.descricao}
                onChange={(e) => setFormData(prev => ({ ...prev, descricao: e.target.value }))}
                placeholder="Descrição opcional do local..."
                rows={3}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSubmit}>
              {editingLocation ? 'Salvar' : 'Criar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
