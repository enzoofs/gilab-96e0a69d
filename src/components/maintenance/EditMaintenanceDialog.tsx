import { useState, useEffect } from 'react';
import { format, parseISO } from 'date-fns';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { updateMaintenanceRecord, updateInstrument, addLog } from '@/lib/storage';
import { markBackupOutdated } from '@/lib/backupStatus';
import type { MaintenanceRecord, InstrumentStatus } from '@/types';

interface EditMaintenanceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  record: MaintenanceRecord | null;
  userId: string;
  userName: string;
  onSuccess: () => void;
}

const STATUS_RETORNO_OPTIONS: { value: InstrumentStatus; label: string }[] = [
  { value: 'disponivel', label: 'Disponível' },
  { value: 'calibracao', label: 'Enviar para Calibração' },
  { value: 'inativo', label: 'Inativar instrumento' },
];

export default function EditMaintenanceDialog({
  open,
  onOpenChange,
  record,
  userId,
  userName,
  onSuccess,
}: EditMaintenanceDialogProps) {
  const [descricao, setDescricao] = useState('');
  const [destino, setDestino] = useState('');
  const [dataEnvio, setDataEnvio] = useState<Date | undefined>();
  const [dataRetorno, setDataRetorno] = useState<Date | undefined>();
  const [observacoes, setObservacoes] = useState('');
  const [statusRetorno, setStatusRetorno] = useState<InstrumentStatus>('disponivel');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isClosing, setIsClosing] = useState(false);

  useEffect(() => {
    if (record) {
      setDescricao(record.descricao);
      setDestino(record.destino || '');
      setDataEnvio(record.dataEnvio ? parseISO(record.dataEnvio) : undefined);
      setDataRetorno(record.dataRetorno ? parseISO(record.dataRetorno) : undefined);
      setObservacoes(record.observacoes || '');
      setStatusRetorno('disponivel');
      setIsClosing(false);
    }
  }, [record]);

  const handleSave = (closeAfter: boolean = false) => {
    if (!record) return;

    if (!descricao.trim()) {
      toast.error('Descrição é obrigatória');
      return;
    }

    setIsSubmitting(true);

    try {
      const updates: Partial<MaintenanceRecord> = {
        descricao: descricao.trim(),
        destino: destino.trim() || undefined,
        dataEnvio: dataEnvio ? format(dataEnvio, 'yyyy-MM-dd') : undefined,
        dataRetorno: dataRetorno ? format(dataRetorno, 'yyyy-MM-dd') : undefined,
        observacoes: observacoes.trim() || undefined,
      };

      // Se está fechando ou tem data de retorno, encerra manutenção
      if (closeAfter || dataRetorno) {
        updates.statusManutencao = 'fechada';
        updates.dataRetorno = dataRetorno 
          ? format(dataRetorno, 'yyyy-MM-dd') 
          : format(new Date(), 'yyyy-MM-dd');
        
        // Atualiza status do instrumento
        updateInstrument(record.instrumentoId, { status: statusRetorno });
        
        addLog(
          'manutencao_encerrada',
          `Manutenção encerrada: ${record.instrumentoCodigo} → ${STATUS_RETORNO_OPTIONS.find(s => s.value === statusRetorno)?.label}`,
          userName,
          userId,
          record.instrumentoId
        );
      } else {
        addLog(
          'manutencao_editada',
          `Manutenção editada: ${record.instrumentoCodigo}`,
          userName,
          userId,
          record.instrumentoId
        );
      }

      updateMaintenanceRecord(record.id, updates);
      markBackupOutdated();

      toast.success(closeAfter || dataRetorno ? 'Manutenção encerrada!' : 'Manutenção atualizada!');
      onSuccess();
      onOpenChange(false);
    } catch (error) {
      toast.error('Erro ao atualizar manutenção');
      console.error(error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const isClosed = record?.statusManutencao === 'fechada';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>
            {isClosed ? 'Detalhes da Manutenção' : 'Editar Manutenção'}
          </DialogTitle>
          <DialogDescription>
            {isClosed 
              ? 'Esta manutenção já foi encerrada.' 
              : 'Atualize os detalhes ou encerre a manutenção.'}
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto space-y-4 py-4">
          {/* Instrumento (somente leitura) */}
          <div className="space-y-2">
            <Label>Instrumento</Label>
            <div className="p-3 rounded-md bg-muted">
              <p className="font-mono font-medium">{record?.instrumentoCodigo}</p>
              <p className="text-sm text-muted-foreground">{record?.instrumentoDescricao}</p>
            </div>
          </div>

          {/* Descrição (obrigatório) */}
          <div className="space-y-2">
            <Label htmlFor="descricao">
              Descrição do problema/serviço <span className="text-destructive">*</span>
            </Label>
            <Textarea
              id="descricao"
              placeholder="Descreva o problema ou serviço..."
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              rows={3}
              disabled={isClosed}
            />
          </div>

          {/* Destino */}
          <div className="space-y-2">
            <Label htmlFor="destino">Destino</Label>
            <Input
              id="destino"
              placeholder="Ex: Oficina X, Fornecedor Y..."
              value={destino}
              onChange={(e) => setDestino(e.target.value)}
              disabled={isClosed}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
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
                    disabled={isClosed}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {dataEnvio ? format(dataEnvio, 'dd/MM/yyyy') : <span>Selecionar</span>}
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

            {/* Data de retorno */}
            <div className="space-y-2">
              <Label>Data de retorno</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      'w-full justify-start text-left font-normal',
                      !dataRetorno && 'text-muted-foreground'
                    )}
                    disabled={isClosed}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {dataRetorno ? format(dataRetorno, 'dd/MM/yyyy') : <span>Selecionar</span>}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={dataRetorno}
                    onSelect={setDataRetorno}
                    initialFocus
                    className="p-3 pointer-events-auto"
                  />
                </PopoverContent>
              </Popover>
            </div>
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
              disabled={isClosed}
            />
          </div>

          {/* Seção de encerramento */}
          {!isClosed && (
            <div className="border-t pt-4 space-y-3">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="closing"
                  checked={isClosing}
                  onChange={(e) => setIsClosing(e.target.checked)}
                  className="rounded border-input"
                />
                <Label htmlFor="closing" className="cursor-pointer font-medium">
                  Encerrar manutenção
                </Label>
              </div>

              {(isClosing || dataRetorno) && (
                <div className="space-y-2 pl-6">
                  <Label>Status do instrumento após encerramento</Label>
                  <Select value={statusRetorno} onValueChange={(v) => setStatusRetorno(v as InstrumentStatus)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {STATUS_RETORNO_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="sticky bottom-0 bg-background pt-4 border-t">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
            {isClosed ? 'Fechar' : 'Cancelar'}
          </Button>
          {!isClosed && (
            <Button onClick={() => handleSave(isClosing)} disabled={isSubmitting}>
              {isSubmitting ? 'Salvando...' : isClosing ? 'Encerrar' : 'Salvar'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
