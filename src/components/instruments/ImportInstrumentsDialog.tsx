import { useState, useRef } from 'react';
import * as XLSX from 'xlsx';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Upload, FileSpreadsheet, AlertCircle, CheckCircle2, X } from 'lucide-react';
import { getInstrumentByTag, addInstrument, generateId, getLocations, addLog, getInstrumentTypes } from '@/lib/storage';
import { markBackupOutdated } from '@/lib/backupStatus';
import type { Instrument, InstrumentCategory, InstrumentStatus, MeasurementUnit } from '@/types';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';

interface ImportInstrumentsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

interface ParsedInstrument {
  tag: string;
  nome: string;
  tipo: string;
  tipoId?: string; // ID do tipo de instrumento encontrado
  tipoMatchWarning?: string; // Aviso se tipo não encontrado
  status: string;
  fabricante?: string;
  local?: string;
  unidade?: string;
  valid: boolean;
  error?: string;
  isDuplicate: boolean;
}

const VALID_CATEGORIES: InstrumentCategory[] = ['dimensional', 'massa', 'pressao', 'temperatura', 'torque', 'eletrico', 'magnetico', 'outro'];
const VALID_STATUSES: InstrumentStatus[] = ['disponivel', 'em_uso', 'calibracao', 'manutencao', 'inativo'];

// Normalize text for matching (remove accents, trim, lowercase, collapse spaces)
function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // Remove accents
    .replace(/\s+/g, " ") // Collapse multiple spaces
    .trim();
}

export default function ImportInstrumentsDialog({ open, onOpenChange, onSuccess }: ImportInstrumentsDialogProps) {
  const { user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [parsedData, setParsedData] = useState<ParsedInstrument[]>([]);
  const [error, setError] = useState('');

  const resetState = () => {
    setParsedData([]);
    setError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError('');
    setIsLoading(true);

    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array' });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as unknown[][];

      if (jsonData.length < 2) {
        setError('Planilha vazia ou sem dados válidos.');
        setIsLoading(false);
        return;
      }

      // Primeira linha são os cabeçalhos
      const headers = (jsonData[0] as string[]).map(h => String(h).toLowerCase().trim());
      
      // Encontrar índices das colunas
      const tagIndex = headers.findIndex(h => h.includes('tag') || h.includes('codigo') || h.includes('código'));
      const nomeIndex = headers.findIndex(h => h.includes('nome') || h.includes('descri'));
      const tipoIndex = headers.findIndex(h => h.includes('tipo'));
      const statusIndex = headers.findIndex(h => h.includes('status'));
      const fabricanteIndex = headers.findIndex(h => h.includes('fabricante') || h.includes('marca'));
      const localIndex = headers.findIndex(h => h.includes('local') || h.includes('maquina') || h.includes('máquina'));
      const unidadeIndex = headers.findIndex(h => h.includes('unidade'));

      if (tagIndex === -1 || nomeIndex === -1) {
        setError('Planilha deve conter colunas "TAG/Código" e "Nome/Descrição".');
        setIsLoading(false);
        return;
      }

      const locations = getLocations();
      const instrumentTypes = getInstrumentTypes().filter(t => t.ativo);
      const parsed: ParsedInstrument[] = [];

      for (let i = 1; i < jsonData.length; i++) {
        const row = jsonData[i] as (string | number | undefined)[];
        const tag = String(row[tagIndex] || '').trim();
        const nome = String(row[nomeIndex] || '').trim();
        
        if (!tag && !nome) continue; // Linha vazia

        const tipo = tipoIndex !== -1 ? String(row[tipoIndex] || '').trim() : '';
        const status = statusIndex !== -1 ? String(row[statusIndex] || 'disponivel').toLowerCase().trim() : 'disponivel';
        const fabricante = fabricanteIndex !== -1 ? String(row[fabricanteIndex] || '').trim() : undefined;
        const local = localIndex !== -1 ? String(row[localIndex] || '').trim() : undefined;
        const unidade = unidadeIndex !== -1 ? String(row[unidadeIndex] || '').trim() : undefined;

        // Match tipo by name (normalized)
        let tipoId: string | undefined;
        let tipoMatchWarning: string | undefined;
        
        if (tipo) {
          const normalizedTipo = normalizeForMatch(tipo);
          const matchedType = instrumentTypes.find(t => normalizeForMatch(t.nome) === normalizedTipo);
          
          if (matchedType) {
            tipoId = matchedType.id;
          } else {
            tipoMatchWarning = `Tipo não encontrado: "${tipo}" → aplicado "outro"`;
          }
        }

        const isDuplicate = !!getInstrumentByTag(tag);
        let valid = true;
        let errorMsg = '';

        if (!tag) {
          valid = false;
          errorMsg = 'TAG obrigatória';
        } else if (!nome) {
          valid = false;
          errorMsg = 'Nome obrigatório';
        } else if (isDuplicate) {
          valid = false;
          errorMsg = 'TAG já existe';
        }

        parsed.push({
          tag,
          nome,
          tipo: tipo || 'outro',
          tipoId,
          tipoMatchWarning,
          status,
          fabricante,
          local,
          unidade,
          valid: valid && !isDuplicate,
          error: errorMsg,
          isDuplicate,
        });
      }

      if (parsed.length === 0) {
        setError('Nenhum instrumento válido encontrado na planilha.');
      } else {
        setParsedData(parsed);
      }
    } catch (err) {
      setError('Erro ao ler o arquivo. Verifique se é um arquivo Excel válido.');
    }

    setIsLoading(false);
  };

  const handleImport = () => {
    if (!user) return;
    
    const validItems = parsedData.filter(p => p.valid);
    if (validItems.length === 0) {
      toast.error('Nenhum instrumento válido para importar');
      return;
    }

    setIsLoading(true);
    const locations = getLocations();
    let imported = 0;
    const typeWarnings: string[] = [];

    for (const item of validItems) {
      // Encontrar local pelo nome
      const location = locations.find(l => 
        l.nome.toLowerCase() === item.local?.toLowerCase()
      );

      // Normalizar categoria (fallback if no type matched)
      let categoria: InstrumentCategory = 'outro';
      const tipoLower = item.tipo.toLowerCase();
      if (VALID_CATEGORIES.includes(tipoLower as InstrumentCategory)) {
        categoria = tipoLower as InstrumentCategory;
      }

      // Normalizar status
      let status: InstrumentStatus = 'disponivel';
      if (VALID_STATUSES.includes(item.status as InstrumentStatus)) {
        status = item.status as InstrumentStatus;
      }

      // Track type warnings
      if (item.tipoMatchWarning) {
        typeWarnings.push(item.tipoMatchWarning);
      }

      const now = new Date().toISOString();
      const instrument: Instrument = {
        id: generateId(),
        tag: item.tag,
        nome: item.nome,
        tipoInstrumentoId: item.tipoId || '', // Link to matched type or empty
        categoria,
        status,
        fabricante: item.fabricante || '',
        unidadeMedicao: (item.unidade as MeasurementUnit) || 'outro',
        localAtualId: location?.id,
        requerCalibracao: !!item.tipoId, // If type matched, assume it has calibration requirements
        dataCriacao: now,
        dataAtualizacao: now,
      };

      addInstrument(instrument);
      imported++;
    }

    // Log e backup
    addLog(
      'instrumentos_importados',
      `Importou ${imported} instrumento(s) via planilha`,
      user.nome,
      user.id
    );
    markBackupOutdated();

    setIsLoading(false);
    
    // Show result with type warnings
    if (typeWarnings.length > 0) {
      const uniqueWarnings = [...new Set(typeWarnings)];
      toast.warning(`${imported} instrumento(s) importado(s). ${uniqueWarnings.length} tipo(s) não encontrado(s).`, {
        description: uniqueWarnings.slice(0, 3).join('\n'),
        duration: 8000,
      });
    } else {
      toast.success(`${imported} instrumento(s) importado(s) com sucesso!`);
    }
    
    resetState();
    onOpenChange(false);
    onSuccess();
  };

  const validCount = parsedData.filter(p => p.valid).length;
  const invalidCount = parsedData.filter(p => !p.valid).length;

  return (
    <Dialog open={open} onOpenChange={(isOpen) => {
      if (!isOpen) resetState();
      onOpenChange(isOpen);
    }}>
      <DialogContent className="max-w-3xl max-h-[90vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5" />
            Importar Instrumentos
          </DialogTitle>
          <DialogDescription>
            Importe instrumentos a partir de uma planilha Excel ou CSV
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {/* Upload Area */}
          {parsedData.length === 0 && (
            <div className="space-y-4">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileSelect}
                className="hidden"
              />
              
              <Button
                variant="outline"
                className="w-full h-32 flex flex-col gap-3 border-dashed"
                onClick={() => fileInputRef.current?.click()}
                disabled={isLoading}
              >
                <Upload className="h-8 w-8" />
                <div className="text-center">
                  <p>Clique para selecionar arquivo</p>
                  <p className="text-xs text-muted-foreground">.xlsx, .xls ou .csv</p>
                </div>
              </Button>

              <Alert>
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  <strong>Formato esperado:</strong> A planilha deve conter colunas como "TAG/Código", "Nome/Descrição", 
                  "Tipo", "Status", "Fabricante", "Local" e "Unidade". A primeira linha deve ser o cabeçalho.
                </AlertDescription>
              </Alert>
            </div>
          )}

          {/* Preview Table */}
          {parsedData.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-4 text-sm">
                <span className="flex items-center gap-1 text-success">
                  <CheckCircle2 className="h-4 w-4" />
                  {validCount} válido(s)
                </span>
                {invalidCount > 0 && (
                  <span className="flex items-center gap-1 text-destructive">
                    <X className="h-4 w-4" />
                    {invalidCount} inválido(s)
                  </span>
                )}
              </div>

              <ScrollArea className="h-[300px] border rounded-md">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[60px]">Status</TableHead>
                      <TableHead>TAG</TableHead>
                      <TableHead>Nome</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Erro</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {parsedData.map((item, index) => (
                      <TableRow key={index} className={!item.valid ? 'bg-destructive/5' : item.tipoMatchWarning ? 'bg-warning/5' : ''}>
                        <TableCell>
                          {item.valid ? (
                            <CheckCircle2 className="h-4 w-4 text-success" />
                          ) : (
                            <X className="h-4 w-4 text-destructive" />
                          )}
                        </TableCell>
                        <TableCell className="font-mono">{item.tag}</TableCell>
                        <TableCell>{item.nome}</TableCell>
                        <TableCell>
                          <div className="flex flex-col">
                            <span>{item.tipo}</span>
                            {item.tipoId && (
                              <Badge variant="outline" className="text-[10px] w-fit text-success border-success/30">
                                Vinculado
                              </Badge>
                            )}
                            {item.tipoMatchWarning && (
                              <span className="text-[10px] text-warning">→ outro</span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>{item.status}</TableCell>
                        <TableCell className="text-destructive text-xs">{item.error}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => {
            resetState();
            onOpenChange(false);
          }}>
            Cancelar
          </Button>
          {parsedData.length > 0 && (
            <>
              <Button variant="secondary" onClick={resetState}>
                Selecionar outro arquivo
              </Button>
              <Button 
                onClick={handleImport} 
                disabled={validCount === 0 || isLoading}
              >
                {isLoading ? 'Importando...' : `Importar ${validCount} instrumento(s)`}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
