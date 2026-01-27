import { useState } from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { CalendarIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { toast } from 'sonner';
import { generateId, addMaintenanceRecord, addLog } from '@/lib/storage';
import { markBackupOutdated } from '@/lib/backupStatus';
import type { Instrument, MaintenanceRecord } from '@/types';

interface RegisterMaintenanceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  instrument: Instrument | null;
  userId: string;
  userName: string;
  onSuccess: () => void;
  onCancel: () => void;
}

export default function RegisterMaintenanceDialog({
  open,
  onOpenChange,
  instrument,
  userId,
  userName,
  onSuccess,
  onCancel,
}: RegisterMaintenanceDialogProps) {
  const [descricao, setDescricao] = useState('');
  const [destino, setDestino] = useState('');
  const [dataEnvio, setDataEnvio] = useState<Date | undefined>(new Date());
  const [observacoes, setObservacoes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = () => {
    if (!instrument) return;

    if (!descricao.trim()) {
      toast.error('Descrição é obrigatória');
      return;
    }

    setIsSubmitting(true);

    try {
      const now = new Date().toISOString();
      const record: MaintenanceRecord = {
        id: generateId(),
        instrumentoId: instrument.id,
        instrumentoCodigo: instrument.tag,
        instrumentoDescricao: instrument.nome,
        descricao: descricao.trim(),
        destino: destino.trim() || undefined,
        dataEnvio: dataEnvio ? format(dataEnvio, 'yyyy-MM-dd') : undefined,
        statusManutencao: 'aberta',
        observacoes: observacoes.trim() || undefined,
        usuarioSistemaId: userId,
        usuarioSistemaNome: userName,
        dataCriacao: now,
        dataAtualizacao: now,
      };

      addMaintenanceRecord(record);
      addLog(
        'manutencao_registrada',
        `Manutenção aberta: ${instrument.tag} - ${descricao.trim().substring(0, 50)}`,
        userName,
        userId,
        instrument.id
      );
      markBackupOutdated();

      toast.success('Manutenção registrada com sucesso!');
      resetForm();
      onSuccess();
    } catch (error) {
      toast.error('Erro ao registrar manutenção');
      console.error(error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancel = () => {
    resetForm();
    onCancel();
  };

  const resetForm = () => {
    setDescricao('');
    setDestino('');
    setDataEnvio(new Date());
    setObservacoes('');
  };

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen) {
      handleCancel();
    }
    onOpenChange(newOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[600px] max-h-[85vh] flex flex-col p-0 gap-0">
        <DialogHeader className="px-6 pt-6 pb-4">
          <DialogTitle>Registrar Manutenção</DialogTitle>
          <DialogDescription>
            Registre os detalhes da manutenção para o instrumento selecionado.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {/* Instrumento (somente leitura) */}
          <div className="space-y-2">
            <Label>Instrumento</Label>
            <div className="p-3 rounded-md bg-muted">
              <p className="font-mono font-medium">{instrument?.tag}</p>
              <p className="text-sm text-muted-foreground">{instrument?.nome}</p>
            </div>
          </div>

          {/* Descrição (obrigatório) */}
          <div className="space-y-2">
            <Label htmlFor="descricao">
              Descrição do problema/serviço <span className="text-destructive">*</span>
            </Label>
            <Textarea
              id="descricao"
              placeholder="Descreva o problema ou serviço a ser realizado..."
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              rows={3}
              className="min-h-[80px] resize-none"
            />
          </div>

          {/* Destino */}
          <div className="space-y-2">
            <Label htmlFor="destino">Destino (onde será enviado)</Label>
            <Input
              id="destino"
              placeholder="Ex: Oficina X, Fornecedor Y, Manutenção interna..."
              value={destino}
              onChange={(e) => setDestino(e.target.value)}
            />
          </div>

          {/* Data de envio */}
          <div className="space-y-2">
            <Label>Data de envio</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={cn(
                    'w-full justify-start text-left font-normal',
                    !dataEnvio && 'text-muted-foreground'
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {dataEnvio ? format(dataEnvio, 'PPP', { locale: ptBR }) : <span>Selecionar data</span>}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={dataEnvio}
                  onSelect={setDataEnvio}
                  initialFocus
                  className="p-3 pointer-events-auto"
                />
              </PopoverContent>
            </Popover>
          </div>

          {/* Observações */}
          <div className="space-y-2">
            <Label htmlFor="observacoes">Observações</Label>
            <Textarea
              id="observacoes"
              placeholder="Observações adicionais..."
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              rows={2}
              className="min-h-[60px] resize-none"
            />
          </div>
        </div>

        <DialogFooter className="px-6 py-4 border-t bg-background">
          <Button variant="outline" onClick={handleCancel} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button onClick={handleSubmit} disabled={isSubmitting}>
            {isSubmitting ? 'Salvando...' : 'Confirmar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
