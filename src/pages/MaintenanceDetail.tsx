import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { getMaintenanceRecords, getInstrumentById, getLocationById, getInstrumentTypeById } from '@/lib/storage';
import type { MaintenanceRecord, Instrument, InstrumentType } from '@/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, Wrench, Package, MapPin, User, Calendar, Clock, ExternalLink, Pencil } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import EditMaintenanceDialog from '@/components/maintenance/EditMaintenanceDialog';

const STATUS_CONFIG = {
  aberta: { label: 'Em aberto', className: 'bg-amber-500/20 text-amber-700 border-amber-500/30' },
  fechada: { label: 'Encerrada', className: 'bg-green-500/20 text-green-700 border-green-500/30' },
};

export default function MaintenanceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [record, setRecord] = useState<MaintenanceRecord | null>(null);
  const [instrument, setInstrument] = useState<Instrument | null>(null);
  const [instrumentType, setInstrumentType] = useState<InstrumentType | null>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);

  const canEdit = user?.perfil === 'admin' || user?.perfil === 'operador';

  useEffect(() => {
    if (id) {
      loadData();
    }
  }, [id]);

  const loadData = () => {
    if (!id) return;
    
    const records = getMaintenanceRecords();
    const found = records.find(r => r.id === id);
    
    if (found) {
      setRecord(found);
      const inst = getInstrumentById(found.instrumentoId);
      if (inst) {
        setInstrument(inst);
        if (inst.tipoInstrumentoId) {
          setInstrumentType(getInstrumentTypeById(inst.tipoInstrumentoId) || null);
        }
      }
    }
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '-';
    try {
      return format(parseISO(dateStr), 'dd/MM/yyyy', { locale: ptBR });
    } catch {
      return dateStr;
    }
  };

  const formatDateTime = (dateStr: string) => {
    try {
      return format(parseISO(dateStr), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });
    } catch {
      return dateStr;
    }
  };

  if (!record) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center text-muted-foreground">
          <Wrench className="w-12 h-12 mx-auto mb-4 opacity-50" />
          <p>Manutenção não encontrada</p>
          <Button variant="link" onClick={() => navigate('/manutencoes')}>
            Voltar para lista
          </Button>
        </div>
      </div>
    );
  }

  const statusConfig = STATUS_CONFIG[record.statusManutencao];
  const locationName = instrument?.localAtualId 
    ? getLocationById(instrument.localAtualId)?.nome || '-'
    : '-';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => navigate('/manutencoes')}>
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <div className="flex-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold">
              Manutenção — <span className="font-mono">{record.instrumentoCodigo}</span>
            </h1>
            <Badge className={statusConfig.className}>
              {statusConfig.label}
            </Badge>
          </div>
          <p className="text-muted-foreground">{record.instrumentoDescricao}</p>
        </div>
        {canEdit && record.statusManutencao === 'aberta' && (
          <Button onClick={() => setIsEditDialogOpen(true)}>
            <Pencil className="w-4 h-4 mr-2" />
            Editar
          </Button>
        )}
      </div>

      {/* Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Card 1: Instrumento vinculado */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Package className="w-5 h-5" />
              Instrumento Vinculado
            </CardTitle>
            <CardDescription>
              Informações do instrumento em manutenção
            </CardDescription>
          </CardHeader>
          <CardContent>
            {instrument ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm text-muted-foreground">Código</p>
                    <p className="font-mono font-medium">{instrument.tag}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Nome</p>
                    <p className="font-medium">{instrument.nome}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Tipo</p>
                    <p className="font-medium">{instrumentType?.nome || instrument.categoria || '-'}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Local Atual</p>
                    <div className="flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-muted-foreground" />
                      <span className="font-medium">{locationName}</span>
                    </div>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Status Atual</p>
                    <Badge variant="outline" className="capitalize">
                      {instrument.status.replace('_', ' ')}
                    </Badge>
                  </div>
                </div>
                <div className="pt-2 border-t">
                  <Link 
                    to={`/instrumentos/${instrument.id}`}
                    className="text-sm text-primary hover:underline inline-flex items-center gap-1"
                  >
                    Ver detalhes do instrumento
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>
              </div>
            ) : (
              <p className="text-muted-foreground">Instrumento não encontrado</p>
            )}
          </CardContent>
        </Card>

        {/* Card 2: Dados da Manutenção */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Wrench className="w-5 h-5" />
              Dados da Manutenção
            </CardTitle>
            <CardDescription>
              Detalhes do registro de manutenção
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="text-sm text-muted-foreground mb-1">Descrição do problema/serviço</p>
              <p className="text-sm bg-muted p-3 rounded-md">{record.descricao}</p>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-muted-foreground">Destino</p>
                <p className="font-medium">{record.destino || '-'}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Status</p>
                <Badge className={statusConfig.className}>
                  {statusConfig.label}
                </Badge>
              </div>
              <div>
                <p className="text-sm text-muted-foreground flex items-center gap-1">
                  <Calendar className="w-3 h-3" />
                  Data de Envio
                </p>
                <p className="font-medium">{formatDate(record.dataEnvio)}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground flex items-center gap-1">
                  <Calendar className="w-3 h-3" />
                  Data de Retorno
                </p>
                <p className="font-medium">{formatDate(record.dataRetorno)}</p>
              </div>
            </div>

            {record.observacoes && (
              <div>
                <p className="text-sm text-muted-foreground mb-1">Observações</p>
                <p className="text-sm bg-muted p-3 rounded-md">{record.observacoes}</p>
              </div>
            )}

            <div className="pt-4 border-t space-y-2 text-sm text-muted-foreground">
              <div className="flex items-center gap-2">
                <User className="w-3 h-3" />
                <span>Registrado por: <span className="text-foreground">{record.usuarioSistemaNome}</span></span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="w-3 h-3" />
                <span>Criado em: <span className="text-foreground">{formatDateTime(record.dataCriacao)}</span></span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="w-3 h-3" />
                <span>Atualizado em: <span className="text-foreground">{formatDateTime(record.dataAtualizacao)}</span></span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Edit Dialog */}
      <EditMaintenanceDialog
        open={isEditDialogOpen}
        onOpenChange={setIsEditDialogOpen}
        record={record}
        userId={user?.id || ''}
        userName={user?.nome || ''}
        onSuccess={loadData}
      />
    </div>
  );
}
