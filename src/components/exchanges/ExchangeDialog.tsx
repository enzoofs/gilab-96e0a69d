import { useState, useMemo, useEffect } from 'react';
import { naturalCompare } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { getInstruments, getLocations, getInstrumentByTag } from '@/lib/storage';
import { executeExchange } from '@/lib/exchanges';
import { canPerformExchange } from '@/lib/auth';
import type { Instrument, Location, ExitDestination } from '@/types';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Separator } from '@/components/ui/separator';
import { toast } from 'sonner';
import { ArrowUp, ArrowDown, MapPin, AlertCircle, User, CheckCircle2, XCircle, CalendarClock } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { format } from 'date-fns';

interface ExchangeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
  preselectedInstrumentId?: string;
}

const EXIT_DESTINATIONS: { value: ExitDestination; label: string }[] = [
  { value: 'disponivel', label: 'Disponível' },
  { value: 'calibracao', label: 'Calibração' },
  { value: 'manutencao', label: 'Manutenção' },
  { value: 'inativo', label: 'Inativo' },
  { value: 'descartado', label: 'Descartado' },
];

export default function ExchangeDialog({ 
  open, 
  onOpenChange, 
  onSuccess,
  preselectedInstrumentId 
}: ExchangeDialogProps) {
  const { user } = useAuth();
  const [instruments, setInstruments] = useState<Instrument[]>([]);
  const [locations] = useState<Location[]>(getLocations().filter(l => l.ativo));
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form state
  const [instrumentoSaiId, setInstrumentoSaiId] = useState<string>('');
  const [instrumentoSaiDestino, setInstrumentoSaiDestino] = useState<ExitDestination>('disponivel');
  const [instrumentoEntraCodigo, setInstrumentoEntraCodigo] = useState<string>('');
  const [localId, setLocalId] = useState<string>('');
  const [motivo, setMotivo] = useState<string>('');
  const [operador, setOperador] = useState<string>('');
  const [dataHora, setDataHora] = useState<string>('');

  // Validation state for instrument entry
  const [instrumentoEntraStatus, setInstrumentoEntraStatus] = useState<'idle' | 'valid' | 'invalid' | 'unavailable'>('idle');
  const [instrumentoEntraMessage, setInstrumentoEntraMessage] = useState<string>('');
  const [showSuggestions, setShowSuggestions] = useState(false);

  // Autocomplete suggestions for available instruments
  const suggestions = useMemo(() => {
    if (!instrumentoEntraCodigo.trim() || instrumentoEntraStatus === 'valid') return [];
    return instruments
      .filter(i => 
        i.status === 'disponivel' &&
        i.tag.toUpperCase().includes(instrumentoEntraCodigo.toUpperCase())
      )
      .sort((a, b) => naturalCompare(a.tag, b.tag))
      .slice(0, 10);
  }, [instruments, instrumentoEntraCodigo, instrumentoEntraStatus]);
  useEffect(() => {
    if (open) {
      setInstruments(getInstruments());
    }
  }, [open]);

  // Reset form when dialog opens
  useEffect(() => {
    if (open) {
      setInstrumentoSaiId('');
      setInstrumentoSaiDestino('disponivel');
      setInstrumentoEntraCodigo('');
      setInstrumentoEntraStatus('idle');
      setInstrumentoEntraMessage('');
      setLocalId('');
      setMotivo('');
      setOperador('');
      setDataHora(format(new Date(), "yyyy-MM-dd'T'HH:mm"));

      // If preselected instrument
      if (preselectedInstrumentId) {
        const inst = getInstruments().find(i => i.id === preselectedInstrumentId);
        if (inst) {
          if (inst.status === 'em_uso') {
            setInstrumentoSaiId(preselectedInstrumentId);
            if (inst.localAtualId) {
              setLocalId(inst.localAtualId);
            }
          } else if (inst.status === 'disponivel') {
            setInstrumentoEntraCodigo(inst.tag);
            validateInstrumentoEntra(inst.tag);
          }
        }
      }
    }
  }, [open, preselectedInstrumentId]);

  // Validate instrument entry code
  const validateInstrumentoEntra = (codigo: string) => {
    if (!codigo.trim()) {
      setInstrumentoEntraStatus('idle');
      setInstrumentoEntraMessage('');
      return;
    }

    const instrumento = getInstrumentByTag(codigo.trim());
    
    if (!instrumento) {
      setInstrumentoEntraStatus('invalid');
      setInstrumentoEntraMessage('Instrumento não encontrado');
      return;
    }

    if (instrumento.status !== 'disponivel') {
      setInstrumentoEntraStatus('unavailable');
      setInstrumentoEntraMessage(`Instrumento não disponível (${instrumento.status})`);
      return;
    }

    setInstrumentoEntraStatus('valid');
    setInstrumentoEntraMessage(`✓ ${instrumento.nome}`);
  };

  // Debounce validation
  useEffect(() => {
    const timer = setTimeout(() => {
      validateInstrumentoEntra(instrumentoEntraCodigo);
    }, 300);
    return () => clearTimeout(timer);
  }, [instrumentoEntraCodigo]);

  // Instruments available to EXIT (em_uso in the selected location)
  const instrumentsToExit = useMemo(() => {
    return instruments.filter(i => 
      i.status === 'em_uso' && 
      (localId ? i.localAtualId === localId : true)
    );
  }, [instruments, localId]);

  // Validation
  const isValid = useMemo(() => {
    const hasInstrumentoSai = !!instrumentoSaiId;
    const hasInstrumentoEntra = instrumentoEntraCodigo.trim() && instrumentoEntraStatus === 'valid';
    const hasAtLeastOne = hasInstrumentoSai || hasInstrumentoEntra;
    const hasDestinationIfExit = !instrumentoSaiId || instrumentoSaiDestino;
    const hasLocal = !!localId;
    const hasMotivo = motivo.trim().length > 0;
    const hasOperador = operador.trim().length > 0;
    
    return hasAtLeastOne && hasDestinationIfExit && hasLocal && hasMotivo && hasOperador;
  }, [instrumentoSaiId, instrumentoEntraCodigo, instrumentoEntraStatus, instrumentoSaiDestino, localId, motivo, operador]);

  const handleSubmit = async () => {
    if (!user) return;
    
    setIsSubmitting(true);
    
    const result = executeExchange({
      instrumentoSaiId: instrumentoSaiId || undefined,
      instrumentoSaiDestino: instrumentoSaiId ? instrumentoSaiDestino : undefined,
      instrumentoEntraCodigo: instrumentoEntraCodigo.trim() || undefined,
      localId,
      motivo,
      operador: operador.trim(),
      usuarioSistema: { id: user.id, nome: user.nome },
      dataHora: dataHora ? new Date(dataHora).toISOString() : undefined,
    });

    setIsSubmitting(false);

    if (result.success) {
      toast.success(result.message);
      onOpenChange(false);
      onSuccess();
    } else {
      toast.error(result.message);
    }
  };

  // Check permission
  if (!canPerformExchange(user)) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Acesso Restrito</DialogTitle>
            <DialogDescription>
              Você não tem permissão para efetuar trocas de instrumentos.
              Entre em contato com um administrador para solicitar acesso.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => onOpenChange(false)}>Fechar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] flex flex-col">
        <DialogHeader className="flex-shrink-0">
          <DialogTitle>Efetuar Troca</DialogTitle>
          <DialogDescription>
            Registre a troca de instrumentos em um local/máquina
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto space-y-6 py-2">
          {/* Local Selection */}
          <div>
            <Label className="flex items-center gap-2 mb-2">
              <MapPin className="w-4 h-4" />
              Máquina/Local *
            </Label>
            <Select value={localId} onValueChange={setLocalId}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione o local..." />
              </SelectTrigger>
              <SelectContent>
                {locations.map(location => (
                  <SelectItem key={location.id} value={location.id}>
                    {location.nome} ({location.tipo === 'maquina' ? 'Máquina' : 'Setor'})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Separator />

          {/* Instrument Exiting */}
          <div className="space-y-3">
            <Label className="flex items-center gap-2 text-destructive">
              <ArrowUp className="w-4 h-4" />
              Instrumento que SAI da máquina
            </Label>
            <Select value={instrumentoSaiId || "none"} onValueChange={(v) => setInstrumentoSaiId(v === "none" ? "" : v)}>
              <SelectTrigger>
                <SelectValue placeholder="Nenhum (opcional)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Nenhum</SelectItem>
                {instrumentsToExit.map(instrument => (
                  <SelectItem key={instrument.id} value={instrument.id}>
                    <span className="font-mono">{instrument.tag}</span> - {instrument.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {instrumentoSaiId && (
              <div>
                <Label className="text-sm text-muted-foreground">Destino do instrumento *</Label>
                <Select 
                  value={instrumentoSaiDestino} 
                  onValueChange={(v) => setInstrumentoSaiDestino(v as ExitDestination)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {EXIT_DESTINATIONS.map(dest => (
                      <SelectItem key={dest.value} value={dest.value}>
                        {dest.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          <Separator />

          {/* Instrument Entering - INPUT com autocomplete */}
          <div className="space-y-3">
            <Label className="flex items-center gap-2 text-success">
              <ArrowDown className="w-4 h-4" />
              Instrumento que ENTRA na máquina
            </Label>
            <div className="relative">
              <Input
                placeholder="Digite o código (TAG) do instrumento..."
                value={instrumentoEntraCodigo}
                onChange={(e) => {
                  setInstrumentoEntraCodigo(e.target.value.toUpperCase());
                  setShowSuggestions(true);
                }}
                onFocus={() => setShowSuggestions(true)}
                onBlur={() => {
                  // Delay to allow click on suggestion
                  setTimeout(() => setShowSuggestions(false), 200);
                }}
                className={
                  instrumentoEntraStatus === 'valid' ? 'border-success pr-10' :
                  instrumentoEntraStatus === 'invalid' || instrumentoEntraStatus === 'unavailable' ? 'border-destructive pr-10' :
                  ''
                }
              />
              {instrumentoEntraStatus === 'valid' && (
                <CheckCircle2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-success" />
              )}
              {(instrumentoEntraStatus === 'invalid' || instrumentoEntraStatus === 'unavailable') && (
                <XCircle className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-destructive" />
              )}
              
              {/* Autocomplete dropdown */}
              {showSuggestions && suggestions.length > 0 && instrumentoEntraStatus !== 'valid' && (
                <div className="absolute z-50 w-full mt-1 bg-background border rounded-md shadow-lg max-h-48 overflow-y-auto">
                  {suggestions.map(inst => (
                    <div
                      key={inst.id}
                      className="px-3 py-2 hover:bg-muted cursor-pointer flex items-center gap-2"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setInstrumentoEntraCodigo(inst.tag);
                        setShowSuggestions(false);
                      }}
                    >
                      <span className="font-mono font-medium">{inst.tag}</span>
                      <span className="text-muted-foreground text-sm">- {inst.nome}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {instrumentoEntraMessage && (
              <p className={`text-sm ${instrumentoEntraStatus === 'valid' ? 'text-success' : 'text-destructive'}`}>
                {instrumentoEntraMessage}
              </p>
            )}
            {instrumentoEntraStatus === 'valid' && (
              <p className="text-sm text-muted-foreground">
                Status será definido automaticamente como <strong>Em Uso</strong>
              </p>
            )}
          </div>

          <Separator />

          {/* Operador - Campo manual */}
          <div>
            <Label htmlFor="operador" className="flex items-center gap-2 mb-2">
              <User className="w-4 h-4" />
              Operador *
            </Label>
            <Input
              id="operador"
              value={operador}
              onChange={(e) => setOperador(e.target.value)}
              placeholder="Nome do operador que realizou a troca..."
            />
            <p className="text-xs text-muted-foreground mt-1">
              Usuário do sistema: {user?.nome}
            </p>
          </div>

          {/* Reason */}
          <div>
            <Label htmlFor="motivo">Motivo da Troca *</Label>
            <Textarea
              id="motivo"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Descreva o motivo da troca..."
              rows={3}
            />
          </div>

          {/* Data/Hora da troca */}
          <div>
            <Label htmlFor="dataHora" className="flex items-center gap-2 mb-2">
              <CalendarClock className="w-4 h-4" />
              Data/Hora da Troca *
            </Label>
            <Input
              id="dataHora"
              type="datetime-local"
              value={dataHora}
              max={format(new Date(), "yyyy-MM-dd'T'HH:mm")}
              onChange={(e) => setDataHora(e.target.value)}
            />
            <p className="text-xs text-muted-foreground mt-1">
              Padrão: data/hora atual. Altere se a troca ocorreu em outro momento.
            </p>
          </div>

          {/* Info Box */}
          <div className="bg-muted p-3 rounded-md text-sm">
            <p className="text-muted-foreground">
              <strong>Registrado por:</strong> {user?.nome}
            </p>
          </div>

          {/* Validation Alert */}
          {!instrumentoSaiId && !instrumentoEntraCodigo.trim() && (
            <Alert>
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                Selecione pelo menos um instrumento (saída ou entrada)
              </AlertDescription>
            </Alert>
          )}
        </div>

        <DialogFooter className="flex-shrink-0 pt-4 border-t mt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button 
            onClick={handleSubmit} 
            disabled={!isValid || isSubmitting}
          >
            {isSubmitting ? 'Processando...' : 'Confirmar Troca'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
