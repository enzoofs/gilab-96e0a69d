import { useState, useRef } from 'react';
import * as XLSX from 'xlsx';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Upload, FileSpreadsheet, AlertCircle, CheckCircle2, X } from 'lucide-react';
import { getInstrumentTypes, addInstrumentType, generateId, addLog } from '@/lib/storage';
import { markBackupOutdated } from '@/lib/backupStatus';
import type { InstrumentType, InstrumentCategory, MeasurementUnit } from '@/types';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';

interface ImportInstrumentTypesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

interface ValidationIssue {
  row: number;
  field: string;
  message: string;
}

interface ParsedInstrumentType {
  nome: string;
  unidadeMedicao: string;
  faixaTrabalho: string;
  resolucao?: string;
  erroMaximoAdmissivel?: number;
  periodicidadeCalibracaoMeses?: number;
  requerCalibracao: boolean;
  observacoes?: string;
  valid: boolean;
  errors: ValidationIssue[];
  rowNumber: number;
}

const VALID_CATEGORIES: InstrumentCategory[] = ['dimensional', 'massa', 'pressao', 'temperatura', 'torque', 'eletrico', 'magnetico', 'outro'];
const VALID_UNITS: MeasurementUnit[] = ['mm', 'cm', 'm', 'kg', 'g', 'bar', 'psi', '°C', '°F', 'N', 'Nm', 'V', 'A', 'Ω', 'G', 'outro'];

// Normalize column names for matching
function normalizeColumnName(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // Remove accents
    .replace(/[_\s]+/g, " ") // Normalize whitespace
    .trim();
}

// Find column index with fuzzy matching
function findColumnIndex(headers: string[], possibleNames: string[]): number {
  const normalizedHeaders = headers.map((h) =>
    h ? normalizeColumnName(String(h)) : ""
  );
  const normalizedNames = possibleNames.map(normalizeColumnName);

  // Priority 1: Exact match
  for (const name of normalizedNames) {
    const idx = normalizedHeaders.indexOf(name);
    if (idx !== -1) return idx;
  }

  // Priority 2: Starts with
  for (const name of normalizedNames) {
    const idx = normalizedHeaders.findIndex((h) => h.startsWith(name));
    if (idx !== -1) return idx;
  }

  // Priority 3: Contains (fallback)
  for (const name of normalizedNames) {
    const idx = normalizedHeaders.findIndex((h) => h.includes(name));
    if (idx !== -1) return idx;
  }

  return -1;
}

// Determine category from unit of measurement (case-sensitive for G=Gauss vs g=gram)
function inferCategory(unidade: string): InstrumentCategory {
  // Check for Gauss first (uppercase G)
  if (unidade === 'G' || unidade.toLowerCase() === 'gauss') return 'magnetico';
  
  const u = unidade.toLowerCase();
  if (['mm', 'cm', 'm'].includes(u)) return 'dimensional';
  if (['kg', 'g'].includes(u)) return 'massa';
  if (['bar', 'psi'].includes(u)) return 'pressao';
  if (['°c', '°f', 'celsius', 'fahrenheit'].includes(u)) return 'temperatura';
  if (['nm', 'n.m'].includes(u)) return 'torque';
  if (['v', 'a', 'ω', 'ohm'].includes(u)) return 'eletrico';
  return 'outro';
}

export default function ImportInstrumentTypesDialog({ open, onOpenChange, onSuccess }: ImportInstrumentTypesDialogProps) {
  const { user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [parsedData, setParsedData] = useState<ParsedInstrumentType[]>([]);
  const [error, setError] = useState('');
  const [importResult, setImportResult] = useState<{ created: number; errors: number } | null>(null);

  const resetState = () => {
    setParsedData([]);
    setError('');
    setImportResult(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const parseAndValidate = (worksheet: XLSX.WorkSheet): ParsedInstrumentType[] => {
    const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as unknown[][];
    
    if (jsonData.length < 2) return [];
    
    const headers = (jsonData[0] as string[]).map(h => String(h || ''));
    
    // Find column indices with flexible matching
    const nomeIndex = findColumnIndex(headers, ['nome', 'tipo', 'name', 'descricao']);
    const unidadeIndex = findColumnIndex(headers, ['unidademedicao', 'unidade', 'unit', 'unid']);
    const faixaIndex = findColumnIndex(headers, ['faixatrabalho', 'faixa', 'range', 'faixa trabalho']);
    const resolucaoIndex = findColumnIndex(headers, ['resolucao', 'resolution', 'res']);
    const emaIndex = findColumnIndex(headers, ['erromaximoadmissivel', 'ema', 'erro maximo', 'erro']);
    const periodicidadeIndex = findColumnIndex(headers, ['periodicidadecalibracaomeses', 'periodicidade', 'meses', 'period']);
    const requerIndex = findColumnIndex(headers, ['requercalibracao', 'requer calibracao', 'calibracao', 'calibrar']);
    const obsIndex = findColumnIndex(headers, ['observacoes', 'obs', 'notas', 'notes']);
    
    // Get existing types for duplicate check
    const existingTypes = getInstrumentTypes();
    const existingNames = new Set(existingTypes.filter(t => t.ativo).map(t => normalizeColumnName(t.nome)));
    const seenNames = new Set<string>();
    
    const parsed: ParsedInstrumentType[] = [];
    
    for (let i = 1; i < jsonData.length; i++) {
      const row = jsonData[i] as (string | number | boolean | undefined)[];
      
      // Skip empty rows
      if (!row || row.every(cell => cell === undefined || cell === null || cell === '')) continue;
      
      const errors: ValidationIssue[] = [];
      const rowNum = i + 1;
      
      // Extract values
      const nome = nomeIndex !== -1 ? String(row[nomeIndex] || '').trim() : '';
      const unidadeMedicao = unidadeIndex !== -1 ? String(row[unidadeIndex] || '').trim() : '';
      const faixaTrabalho = faixaIndex !== -1 ? String(row[faixaIndex] || '').trim() : '';
      const resolucao = resolucaoIndex !== -1 ? String(row[resolucaoIndex] || '').trim() : undefined;
      const observacoes = obsIndex !== -1 ? String(row[obsIndex] || '').trim() : undefined;
      
      // Parse numeric values
      let erroMaximoAdmissivel: number | undefined;
      if (emaIndex !== -1 && row[emaIndex] !== undefined && row[emaIndex] !== '') {
        const emaValue = parseFloat(String(row[emaIndex]).replace(',', '.'));
        if (!isNaN(emaValue)) {
          erroMaximoAdmissivel = emaValue;
        }
      }
      
      let periodicidadeCalibracaoMeses: number | undefined;
      if (periodicidadeIndex !== -1 && row[periodicidadeIndex] !== undefined && row[periodicidadeIndex] !== '') {
        const periodValue = parseInt(String(row[periodicidadeIndex]), 10);
        if (!isNaN(periodValue)) {
          periodicidadeCalibracaoMeses = periodValue;
        }
      }
      
      // Parse requerCalibracao
      let requerCalibracao = false;
      if (requerIndex !== -1 && row[requerIndex] !== undefined) {
        const requerRaw = String(row[requerIndex]).toLowerCase().trim();
        requerCalibracao = ['true', 'sim', 'yes', '1', 'verdadeiro', 'x'].includes(requerRaw);
      }
      
      // Validate required fields
      if (!nome) {
        errors.push({ row: rowNum, field: 'nome', message: 'Nome é obrigatório' });
      } else {
        const normalizedName = normalizeColumnName(nome);
        if (existingNames.has(normalizedName)) {
          errors.push({ row: rowNum, field: 'nome', message: 'Nome já existe no sistema' });
        } else if (seenNames.has(normalizedName)) {
          errors.push({ row: rowNum, field: 'nome', message: 'Nome duplicado na planilha' });
        } else {
          seenNames.add(normalizedName);
        }
      }
      
      if (!unidadeMedicao) {
        errors.push({ row: rowNum, field: 'unidadeMedicao', message: 'Unidade de medição é obrigatória' });
      }
      
      if (!faixaTrabalho) {
        errors.push({ row: rowNum, field: 'faixaTrabalho', message: 'Faixa de trabalho é obrigatória' });
      }
      
      // Validate conditional fields for requerCalibracao
      if (requerCalibracao) {
        if (erroMaximoAdmissivel === undefined) {
          errors.push({ row: rowNum, field: 'erroMaximoAdmissivel', message: 'EMA obrigatório quando requer calibração' });
        } else if (erroMaximoAdmissivel < 0) {
          errors.push({ row: rowNum, field: 'erroMaximoAdmissivel', message: 'EMA deve ser >= 0' });
        }
        
        if (periodicidadeCalibracaoMeses === undefined) {
          errors.push({ row: rowNum, field: 'periodicidadeCalibracaoMeses', message: 'Periodicidade obrigatória quando requer calibração' });
        } else if (periodicidadeCalibracaoMeses <= 0) {
          errors.push({ row: rowNum, field: 'periodicidadeCalibracaoMeses', message: 'Periodicidade deve ser > 0' });
        }
      }
      
      parsed.push({
        nome,
        unidadeMedicao,
        faixaTrabalho,
        resolucao: resolucao || undefined,
        erroMaximoAdmissivel,
        periodicidadeCalibracaoMeses,
        requerCalibracao,
        observacoes: observacoes || undefined,
        valid: errors.length === 0,
        errors,
        rowNumber: rowNum,
      });
    }
    
    return parsed;
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError('');
    setIsLoading(true);
    setImportResult(null);

    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array' });
      
      // Find sheet by name (case-insensitive)
      const sheetNames = workbook.SheetNames;
      let targetSheetIndex = -1;
      
      // Look for sheet containing "tipo", "tipos", or "instrument type"
      for (let i = 0; i < sheetNames.length; i++) {
        const name = sheetNames[i].toLowerCase();
        if (name.includes('tipo') || name.includes('instrument type')) {
          targetSheetIndex = i;
          break;
        }
      }
      
      // If not found and only one sheet, use it
      if (targetSheetIndex === -1 && sheetNames.length === 1) {
        targetSheetIndex = 0;
      }
      
      if (targetSheetIndex === -1) {
        setError('Nenhuma aba de "Tipos" encontrada. Use nome contendo "tipo" ou envie arquivo com apenas uma aba.');
        setIsLoading(false);
        return;
      }
      
      const worksheet = workbook.Sheets[sheetNames[targetSheetIndex]];
      const parsed = parseAndValidate(worksheet);
      
      if (parsed.length === 0) {
        setError('Nenhum dado válido encontrado na planilha. Verifique a estrutura.');
        setIsLoading(false);
        return;
      }
      
      setParsedData(parsed);
    } catch (err) {
      console.error('Error parsing file:', err);
      setError('Erro ao ler o arquivo. Verifique se é um arquivo Excel válido.');
    }

    setIsLoading(false);
  };

  const handleImport = () => {
    if (!user) return;
    
    const validItems = parsedData.filter(p => p.valid);
    if (validItems.length === 0) {
      toast.error('Nenhum tipo válido para importar');
      return;
    }

    setIsLoading(true);
    const now = new Date().toISOString();
    let created = 0;

    for (const item of validItems) {
      // Infer category from unit
      const categoria = inferCategory(item.unidadeMedicao);
      
      // Normalize unit (case-sensitive for G=Gauss)
      let unidade: MeasurementUnit = 'outro';
      const unidadeTrimmed = item.unidadeMedicao.trim();
      
      // Exact match first for case-sensitive units like G (Gauss) vs g (gram)
      if (unidadeTrimmed === 'G') {
        unidade = 'G';
      } else {
        const unidadeLower = unidadeTrimmed.toLowerCase();
        const matchedUnit = VALID_UNITS.find(u => u.toLowerCase() === unidadeLower && u !== 'G');
        if (matchedUnit) {
          unidade = matchedUnit;
        }
      }
      
      const newType: InstrumentType = {
        id: generateId(),
        nome: item.nome,
        categoria,
        aplicavelPara: 'todos',
        unidadeMedicao: unidade,
        faixaTrabalho: item.faixaTrabalho,
        resolucao: item.resolucao,
        erroMaximoAdmissivel: item.erroMaximoAdmissivel,
        periodicidadeCalibracaoMeses: item.periodicidadeCalibracaoMeses,
        requerCalibracao: item.requerCalibracao,
        descricao: item.observacoes,
        ativo: true,
        dataCriacao: now,
        dataAtualizacao: now,
      };

      addInstrumentType(newType);
      created++;
    }

    // Log and mark backup as outdated
    addLog(
      'configuracao_alterada',
      `Importou ${created} tipo(s) de instrumento via planilha`,
      user.nome,
      user.id
    );
    markBackupOutdated();

    setIsLoading(false);
    setImportResult({ 
      created, 
      errors: parsedData.filter(p => !p.valid).length 
    });
    toast.success(`${created} tipo(s) importado(s) com sucesso!`);
  };

  const handleClose = () => {
    resetState();
    onOpenChange(false);
    if (importResult && importResult.created > 0) {
      onSuccess();
    }
  };

  const validCount = parsedData.filter(p => p.valid).length;
  const invalidCount = parsedData.filter(p => !p.valid).length;
  const allErrors = parsedData.flatMap(p => p.errors);

  return (
    <Dialog open={open} onOpenChange={(isOpen) => {
      if (!isOpen) resetState();
      onOpenChange(isOpen);
    }}>
      <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5" />
            Importar Tipos de Instrumento
          </DialogTitle>
          <DialogDescription>
            Importe tipos de instrumento a partir de uma planilha Excel ou CSV
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-hidden flex flex-col space-y-4">
          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {/* Import Result */}
          {importResult && (
            <Alert className="bg-success/10 border-success">
              <CheckCircle2 className="h-4 w-4 text-success" />
              <AlertDescription>
                <strong>Importação concluída!</strong>
                <br />
                {importResult.created} tipo(s) criado(s)
                {importResult.errors > 0 && `, ${importResult.errors} linha(s) ignorada(s)`}
              </AlertDescription>
            </Alert>
          )}

          {/* Upload Area */}
          {parsedData.length === 0 && !importResult && (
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
                  <strong>Colunas esperadas:</strong>
                  <ul className="list-disc list-inside mt-1 text-xs space-y-0.5">
                    <li><strong>nome</strong> (obrigatório, único)</li>
                    <li><strong>unidadeMedicao</strong> (obrigatório): mm, cm, kg, bar, °C, etc.</li>
                    <li><strong>faixaTrabalho</strong> (obrigatório): ex: "0-150 mm"</li>
                    <li><strong>resolucao</strong> (opcional)</li>
                    <li><strong>erroMaximoAdmissivel</strong> (obrigatório se requerCalibracao=true)</li>
                    <li><strong>periodicidadeCalibracaoMeses</strong> (obrigatório se requerCalibracao=true)</li>
                    <li><strong>requerCalibracao</strong> (true/false, sim/não)</li>
                    <li><strong>observacoes</strong> (opcional)</li>
                  </ul>
                </AlertDescription>
              </Alert>
            </div>
          )}

          {/* Preview Table */}
          {parsedData.length > 0 && !importResult && (
            <div className="space-y-3 flex-1 overflow-hidden flex flex-col">
              <div className="flex items-center gap-4 text-sm">
                <span className="flex items-center gap-1 text-success">
                  <CheckCircle2 className="h-4 w-4" />
                  {validCount} válido(s)
                </span>
                {invalidCount > 0 && (
                  <span className="flex items-center gap-1 text-destructive">
                    <X className="h-4 w-4" />
                    {invalidCount} com erro(s)
                  </span>
                )}
              </div>

              <ScrollArea className="flex-1 border rounded-md">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[50px]">Linha</TableHead>
                      <TableHead className="w-[50px]">Status</TableHead>
                      <TableHead>Nome</TableHead>
                      <TableHead>Unidade</TableHead>
                      <TableHead>Faixa</TableHead>
                      <TableHead>Periodicidade</TableHead>
                      <TableHead>Calibrar</TableHead>
                      <TableHead>Erros</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {parsedData.map((item, index) => (
                      <TableRow key={index} className={!item.valid ? 'bg-destructive/5' : ''}>
                        <TableCell className="text-muted-foreground font-mono text-xs">
                          {item.rowNumber}
                        </TableCell>
                        <TableCell>
                          {item.valid ? (
                            <CheckCircle2 className="h-4 w-4 text-success" />
                          ) : (
                            <X className="h-4 w-4 text-destructive" />
                          )}
                        </TableCell>
                        <TableCell className="font-medium">{item.nome || '-'}</TableCell>
                        <TableCell>{item.unidadeMedicao || '-'}</TableCell>
                        <TableCell className="max-w-[150px] truncate">{item.faixaTrabalho || '-'}</TableCell>
                        <TableCell>
                          {item.periodicidadeCalibracaoMeses 
                            ? `${item.periodicidadeCalibracaoMeses}m` 
                            : '-'}
                        </TableCell>
                        <TableCell>
                          <Badge variant={item.requerCalibracao ? 'default' : 'secondary'}>
                            {item.requerCalibracao ? 'Sim' : 'Não'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-destructive text-xs max-w-[200px]">
                          {item.errors.map(e => e.message).join('; ')}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>

              {/* Error Details */}
              {allErrors.length > 0 && (
                <div className="border rounded-md p-3 bg-destructive/5">
                  <p className="text-sm font-medium text-destructive mb-2">
                    Erros encontrados ({allErrors.length}):
                  </p>
                  <ScrollArea className="max-h-[100px]">
                    <ul className="text-xs space-y-1">
                      {allErrors.slice(0, 20).map((err, i) => (
                        <li key={i} className="text-destructive">
                          Linha {err.row}: {err.field} - {err.message}
                        </li>
                      ))}
                      {allErrors.length > 20 && (
                        <li className="text-muted-foreground">
                          ...e mais {allErrors.length - 20} erro(s)
                        </li>
                      )}
                    </ul>
                  </ScrollArea>
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleClose}>
            {importResult ? 'Fechar' : 'Cancelar'}
          </Button>
          {parsedData.length > 0 && !importResult && (
            <>
              <Button variant="secondary" onClick={resetState}>
                Selecionar outro arquivo
              </Button>
              <Button 
                onClick={handleImport} 
                disabled={validCount === 0 || isLoading}
              >
                {isLoading ? 'Importando...' : `Importar ${validCount} tipo(s)`}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
