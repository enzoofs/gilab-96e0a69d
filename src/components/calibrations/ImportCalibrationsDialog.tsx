import { useState, useRef, useMemo } from 'react';
import * as XLSX from 'xlsx';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Upload, FileSpreadsheet, AlertCircle, CheckCircle2, X, Download, Calendar, Calculator } from 'lucide-react';
import { 
  getInstrumentByTag, 
  getInstruments,
  getInstrumentById,
  getInstrumentTypeById,
  generateId, 
  addLog,
  addCalibrationsBatch,
  getCalibrations
} from '@/lib/storage';
import { markBackupOutdated } from '@/lib/backupStatus';
import { calculateConformity, calculateExpirationDate } from '@/lib/calibration';
import type { Calibration, CalibrationResult } from '@/types';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { format, parseISO, isValid } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface ImportCalibrationsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

interface ParsedCalibration {
  rowNumber: number;
  codigo: string;
  instrumentoId?: string;
  instrumentoNome?: string;
  dataCalibracao: string;
  dataVencimento?: string; // Aceita da planilha ou calcula
  dataVencimentoOrigem: 'planilha' | 'calculado'; // Origem do vencimento
  periodicidadeMeses?: number;
  erro: number | null;
  incerteza: number | null;
  ema: number | null;
  resultadoCalculado?: CalibrationResult;
  resultadoOriginal?: string;
  laboratorio?: string; // Opcional
  certificado?: string; // Opcional
  observacoes?: string;
  custo?: number;
  responsavel?: string;
  valid: boolean;
  error?: string;
  warning?: string;
}

interface ImportResult {
  calibracoesCriadas: number;
  calibracoesFalharam: number;
  erros: string[];
  vinculos: string[];
  storageKey: string;
  totalRegistros: number;
}

/**
 * Normaliza texto para matching robusto
 */
function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // Remove acentos
    .replace(/[–—―]/g, "-") // Normaliza travessões para hífen
    .replace(/[.,;:!?'"()[\]{}]/g, "") // Remove pontuação
    .replace(/\s+/g, " ") // Colapsa múltiplos espaços
    .trim();
}

/**
 * Parseia data flexível (YYYY-MM-DD, DD/MM/YYYY, número do Excel)
 */
function parseFlexibleDate(value: unknown): Date | null {
  if (!value) return null;
  
  // Número do Excel
  if (typeof value === 'number') {
    const excelEpoch = new Date(1899, 11, 30);
    const date = new Date(excelEpoch.getTime() + value * 86400000);
    return isValid(date) ? date : null;
  }
  
  const str = String(value).trim();
  if (!str) return null;
  
  // Tenta YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const d = parseISO(str);
    return isValid(d) ? d : null;
  }
  
  // Tenta DD/MM/YYYY
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(str)) {
    const [day, month, year] = str.split('/').map(Number);
    const d = new Date(year, month - 1, day);
    return isValid(d) ? d : null;
  }
  
  // Tenta ISO completo
  try {
    const d = new Date(str);
    return isValid(d) ? d : null;
  } catch {
    return null;
  }
}

/**
 * Parseia número de forma flexível
 */
function parseFlexibleNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  
  if (typeof value === 'number') {
    return isNaN(value) ? null : value;
  }
  
  const str = String(value).trim().replace(',', '.');
  const num = parseFloat(str);
  return isNaN(num) ? null : num;
}

export default function ImportCalibrationsDialog({ open, onOpenChange, onSuccess }: ImportCalibrationsDialogProps) {
  const { user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [parsedData, setParsedData] = useState<ParsedCalibration[]>([]);
  const [error, setError] = useState('');
  const [importResult, setImportResult] = useState<ImportResult | null>(null);

  const resetState = () => {
    setParsedData([]);
    setError('');
    setImportResult(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const findColumnIndex = (headers: string[], ...keywords: string[]): number => {
    return headers.findIndex(h => 
      keywords.some(kw => h.includes(kw))
    );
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
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as unknown[][];

      if (jsonData.length < 2) {
        setError('Planilha vazia ou sem dados válidos.');
        setIsLoading(false);
        return;
      }

      // Parse headers
      const headers = (jsonData[0] as string[]).map(h => 
        normalizeForMatch(String(h || ''))
      );

      // Find column indexes
      const codigoIndex = findColumnIndex(headers, 'codigo', 'tag', 'instrumento');
      const dataCalibracaoIndex = findColumnIndex(headers, 'datacalibracao', 'data calibracao', 'data');
      const dataVencimentoIndex = findColumnIndex(headers, 'datavencimento', 'data vencimento', 'vencimento');
      const erroIndex = findColumnIndex(headers, 'erro');
      const incertezaIndex = findColumnIndex(headers, 'incerteza');
      const emaIndex = findColumnIndex(headers, 'ema', 'erromaxim');
      const laboratorioIndex = findColumnIndex(headers, 'laboratorio', 'lab');
      const certificadoIndex = findColumnIndex(headers, 'certificado', 'cert');
      const observacoesIndex = findColumnIndex(headers, 'observ', 'obs', 'notas');
      const custoIndex = findColumnIndex(headers, 'custo', 'valor', 'preco');
      const resultadoIndex = findColumnIndex(headers, 'resultado', 'conformidade');
      const responsavelIndex = findColumnIndex(headers, 'responsavel', 'resp');

      // Validate required columns (apenas codigo e datacalibracao são obrigatórios)
      const missingCols: string[] = [];
      if (codigoIndex === -1) missingCols.push('codigo');
      if (dataCalibracaoIndex === -1) missingCols.push('datacalibracao');
      if (erroIndex === -1) missingCols.push('erro');
      if (incertezaIndex === -1) missingCols.push('incerteza');
      if (emaIndex === -1) missingCols.push('ema');
      // laboratorio e certificado são OPCIONAIS

      if (missingCols.length > 0) {
        setError(`Colunas obrigatórias não encontradas: ${missingCols.join(', ')}`);
        setIsLoading(false);
        return;
      }

      // Index instruments by normalized tag
      const instruments = getInstruments();
      const instrumentIndex = new Map<string, typeof instruments[0]>();
      for (const inst of instruments) {
        instrumentIndex.set(normalizeForMatch(inst.tag), inst);
      }

      const parsed: ParsedCalibration[] = [];

      for (let i = 1; i < jsonData.length; i++) {
        const row = jsonData[i] as unknown[];
        const codigo = String(row[codigoIndex] || '').trim();
        
        if (!codigo) continue;

        const codigoNormalizado = normalizeForMatch(codigo);
        const instrument = instrumentIndex.get(codigoNormalizado);

        // Parse values
        const dataCalibracao = parseFlexibleDate(row[dataCalibracaoIndex]);
        const dataVencimentoPlanilha = dataVencimentoIndex !== -1 ? parseFlexibleDate(row[dataVencimentoIndex]) : null;
        const erro = parseFlexibleNumber(row[erroIndex]);
        const incerteza = parseFlexibleNumber(row[incertezaIndex]);
        const ema = parseFlexibleNumber(row[emaIndex]);
        const laboratorio = laboratorioIndex !== -1 ? String(row[laboratorioIndex] || '').trim() : undefined;
        const certificado = certificadoIndex !== -1 ? String(row[certificadoIndex] || '').trim() : undefined;
        const observacoes = observacoesIndex !== -1 ? String(row[observacoesIndex] || '').trim() : undefined;
        const custo = custoIndex !== -1 ? parseFlexibleNumber(row[custoIndex]) : undefined;
        const resultadoOriginal = resultadoIndex !== -1 ? String(row[resultadoIndex] || '').trim().toLowerCase() : undefined;
        const responsavel = responsavelIndex !== -1 ? String(row[responsavelIndex] || '').trim() : undefined;

        // Determine resultado: usar valor informado ou calcular
        let resultadoCalculado: CalibrationResult | undefined;
        if (resultadoOriginal) {
          // Primeiro verifica se veio resultado na planilha
          const normalized = normalizeForMatch(resultadoOriginal);
          if (normalized === 'conforme' || normalized === 'ok' || normalized === 'aprovado') {
            resultadoCalculado = 'conforme';
          } else if (normalized.includes('nao') || normalized === 'reprovado' || normalized === 'falha') {
            resultadoCalculado = 'nao_conforme';
          }
        }
        // Se não veio, calcula automaticamente: |erro| + incerteza <= ema
        if (!resultadoCalculado && erro !== null && incerteza !== null && ema !== null && ema > 0) {
          resultadoCalculado = calculateConformity(erro, incerteza, ema);
        }

        // Determinar data de vencimento: prioridade para planilha, senão calcula
        let dataVencimento: string | undefined;
        let dataVencimentoOrigem: 'planilha' | 'calculado' = 'calculado';
        let periodicidadeMeses: number | undefined;
        
        if (dataVencimentoPlanilha) {
          // Usa data de vencimento da planilha diretamente (sem recalcular)
          dataVencimento = dataVencimentoPlanilha.toISOString();
          dataVencimentoOrigem = 'planilha';
        } else if (instrument && dataCalibracao) {
          // Calcula a partir da periodicidade do tipo (último dia do mês)
          const tipo = instrument.tipoInstrumentoId ? getInstrumentTypeById(instrument.tipoInstrumentoId) : null;
          if (tipo?.periodicidadeCalibracaoMeses) {
            periodicidadeMeses = tipo.periodicidadeCalibracaoMeses;
            const vencimento = calculateExpirationDate(dataCalibracao, periodicidadeMeses);
            dataVencimento = vencimento.toISOString();
            dataVencimentoOrigem = 'calculado';
          }
        }

        // Validate
        let valid = true;
        let errorMsg = '';
        let warning = '';

        if (!instrument) {
          valid = false;
          errorMsg = `Instrumento "${codigo}" não encontrado`;
        } else if (!dataCalibracao) {
          valid = false;
          errorMsg = 'Data de calibração inválida';
        } else if (erro === null || incerteza === null || ema === null) {
          valid = false;
          errorMsg = 'Erro, Incerteza e EMA são obrigatórios';
        } else if (ema <= 0) {
          valid = false;
          errorMsg = 'EMA deve ser maior que zero';
        } else if (!dataVencimento) {
          valid = false;
          errorMsg = 'Data de vencimento não informada e instrumento sem periodicidade definida';
        }

        if (valid && resultadoCalculado === 'nao_conforme') {
          warning = 'Não conforme (|erro| + incerteza > ema)';
        }

        parsed.push({
          rowNumber: i + 1,
          codigo,
          instrumentoId: instrument?.id,
          instrumentoNome: instrument?.nome,
          dataCalibracao: dataCalibracao ? dataCalibracao.toISOString() : '',
          dataVencimento,
          dataVencimentoOrigem,
          periodicidadeMeses,
          erro,
          incerteza,
          ema,
          resultadoCalculado,
          resultadoOriginal,
          laboratorio: laboratorio || undefined,
          certificado: certificado || undefined,
          observacoes: observacoes || undefined,
          custo: custo || undefined,
          responsavel: responsavel || undefined,
          valid,
          error: errorMsg || undefined,
          warning: warning || undefined,
        });
      }

      if (parsed.length === 0) {
        setError('Nenhuma calibração válida encontrada na planilha.');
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

    setIsLoading(true);
    const now = new Date().toISOString();
    const erros: string[] = [];
    const vinculos: string[] = [];

    const validData = parsedData.filter(p => p.valid);
    const invalidData = parsedData.filter(p => !p.valid);

    // Collect errors
    invalidData.slice(0, 10).forEach(item => {
      erros.push(`Linha ${item.rowNumber}: ${item.error}`);
    });

    // Build calibrations
    const calibrationsToSave: Calibration[] = [];

    for (const item of validData) {
      if (!item.instrumentoId || !item.dataVencimento) continue;

      const calibration: Calibration = {
        id: generateId(),
        instrumentoId: item.instrumentoId,
        dataCalibracao: item.dataCalibracao,
        dataVencimento: item.dataVencimento,
        laboratorio: item.laboratorio || 'Não informado',
        numeroCertificado: item.certificado || undefined,
        erro: item.erro ?? undefined,
        incerteza: item.incerteza ?? undefined,
        ema: item.ema ?? undefined,
        resultado: item.resultadoCalculado || 'conforme',
        observacoes: item.observacoes,
        custo: item.custo,
        usuarioId: user.id,
        dataCriacao: now,
      };

      calibrationsToSave.push(calibration);
      const origemVenc = item.dataVencimentoOrigem === 'planilha' ? '📋' : '🔢';
      vinculos.push(`${item.codigo} → ${format(parseISO(item.dataCalibracao), 'dd/MM/yyyy')} ${origemVenc} (${item.resultadoCalculado === 'conforme' ? '✓' : '✗'})`);
    }

    // Save batch
    const saveResult = addCalibrationsBatch(calibrationsToSave);

    // Log
    for (const item of validData) {
      const instrument = getInstrumentById(item.instrumentoId!);
      addLog(
        'calibracao_registrada', 
        `Calibração do instrumento "${instrument?.tag}" importada via planilha - Resultado: ${item.resultadoCalculado}`,
        user.nome, 
        user.id, 
        item.instrumentoId
      );
    }

    markBackupOutdated();

    const finalCount = getCalibrations().length;

    // Check save result
    if (saveResult.saved !== saveResult.total) {
      erros.unshift(`⚠️ Falha ao salvar: esperado ${saveResult.total}, salvo ${saveResult.saved}`);
    }

    setIsLoading(false);
    setImportResult({
      calibracoesCriadas: saveResult.saved,
      calibracoesFalharam: invalidData.length,
      erros,
      vinculos: vinculos.slice(0, 20),
      storageKey: 'app_calibracoes',
      totalRegistros: finalCount,
    });
  };

  const handleDownloadTemplate = () => {
    const template = [
      ['codigo', 'datacalibracao', 'datavencimento', 'erro', 'incerteza', 'ema', 'resultado', 'laboratorio', 'certificado', 'observacoes', 'custo', 'responsavel'],
      ['DB-MC 144', '2025-12-15', '2026-12-15', '0.004', '0.002', '0.01', '', 'LabCal MG', 'CERT-2025-991', 'Ajuste OK', '350', 'João Silva'],
      ['PAQU-001', '2025-11-20', '', '0.001', '0.0005', '0.005', 'conforme', '', '', '', '500', ''],
    ];

    const ws = XLSX.utils.aoa_to_sheet(template);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Calibracoes');
    XLSX.writeFile(wb, 'modelo_importacao_calibracoes.xlsx');
    toast.success('Modelo baixado com sucesso!');
  };

  const handleClose = () => {
    resetState();
    onOpenChange(false);
    if (importResult && importResult.calibracoesCriadas > 0) {
      onSuccess();
    }
  };

  // Statistics
  const validCount = parsedData.filter(p => p.valid).length;
  const invalidCount = parsedData.filter(p => !p.valid).length;
  const conformeCount = parsedData.filter(p => p.valid && p.resultadoCalculado === 'conforme').length;
  const naoConformeCount = parsedData.filter(p => p.valid && p.resultadoCalculado === 'nao_conforme').length;

  const formatDate = (dateStr: string) => {
    try {
      return format(parseISO(dateStr), 'dd/MM/yyyy', { locale: ptBR });
    } catch {
      return '-';
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Calendar className="w-5 h-5" />
            Importar Calibrações
          </DialogTitle>
          <DialogDescription>
            Importe calibrações via planilha Excel/CSV. Se datavencimento vier na planilha, será usada diretamente. Caso contrário, será calculada. O resultado é calculado automaticamente se não informado.
          </DialogDescription>
        </DialogHeader>

        {/* Import Result */}
        {importResult ? (
          <div className="space-y-4 py-4">
            <Alert className={importResult.calibracoesCriadas > 0 ? "border-green-500 bg-green-50 dark:bg-green-950/20" : "border-red-500 bg-red-50 dark:bg-red-950/20"}>
              <CheckCircle2 className="h-4 w-4" />
              <AlertDescription>
                <div className="space-y-2">
                  <p className="font-semibold">
                    Importação concluída: {importResult.calibracoesCriadas} calibração(ões) criada(s)
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Armazenado em: <code className="bg-muted px-1 rounded">{importResult.storageKey}</code> ({importResult.totalRegistros} registros)
                  </p>
                  {importResult.calibracoesFalharam > 0 && (
                    <p className="text-sm text-yellow-600">
                      ⚠️ {importResult.calibracoesFalharam} linha(s) inválida(s) descartada(s)
                    </p>
                  )}
                </div>
              </AlertDescription>
            </Alert>

            {/* Vinculos realizados */}
            {importResult.vinculos.length > 0 && (
              <div className="space-y-2">
                <h4 className="font-medium text-sm">Calibrações importadas:</h4>
                <ScrollArea className="h-32 border rounded-md p-2">
                  <ul className="text-sm space-y-1">
                    {importResult.vinculos.map((v, i) => (
                      <li key={i} className="text-muted-foreground">{v}</li>
                    ))}
                  </ul>
                </ScrollArea>
              </div>
            )}

            {/* Errors */}
            {importResult.erros.length > 0 && (
              <div className="space-y-2">
                <h4 className="font-medium text-sm text-red-600">Erros encontrados:</h4>
                <ScrollArea className="h-32 border border-red-200 rounded-md p-2">
                  <ul className="text-sm space-y-1">
                    {importResult.erros.map((e, i) => (
                      <li key={i} className="text-red-600">{e}</li>
                    ))}
                  </ul>
                </ScrollArea>
              </div>
            )}

            <DialogFooter>
              <Button onClick={handleClose}>Fechar</Button>
            </DialogFooter>
          </div>
        ) : (
          <>
            {/* Upload Area */}
            {parsedData.length === 0 && (
              <div className="space-y-4 py-4">
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={handleDownloadTemplate}>
                    <Download className="w-4 h-4 mr-2" />
                    Baixar Modelo
                  </Button>
                </div>

              <Alert>
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>
                    <strong>Colunas obrigatórias:</strong> codigo, datacalibracao, erro, incerteza, ema
                    <br />
                    <strong>Opcionais:</strong> datavencimento, laboratorio, certificado, resultado, observacoes, custo, responsavel
                    <br />
                    Se datavencimento não for informada, será calculada automaticamente. Se resultado não for informado, será calculado como |erro| + incerteza ≤ ema.
                  </AlertDescription>
                </Alert>

                <div 
                  className="border-2 border-dashed rounded-lg p-8 text-center cursor-pointer hover:bg-muted/50 transition-colors"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls"
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                  <FileSpreadsheet className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">
                    Clique para selecionar ou arraste um arquivo Excel
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Formatos: .xlsx, .xls
                  </p>
                </div>

                {error && (
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                )}
              </div>
            )}

            {/* Preview Table */}
            {parsedData.length > 0 && (
              <div className="flex-1 overflow-hidden flex flex-col space-y-4">
                {/* Stats */}
                <div className="flex gap-4 flex-wrap">
                  <Badge variant="outline" className="gap-1">
                    Total: {parsedData.length}
                  </Badge>
                  <Badge className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400 gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    Válidas: {validCount}
                  </Badge>
                  {invalidCount > 0 && (
                    <Badge className="bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400 gap-1">
                      <X className="w-3 h-3" />
                      Inválidas: {invalidCount}
                    </Badge>
                  )}
                  <Badge className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400 gap-1">
                    Conforme: {conformeCount}
                  </Badge>
                  {naoConformeCount > 0 && (
                    <Badge className="bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400 gap-1">
                      Não conforme: {naoConformeCount}
                    </Badge>
                  )}
                </div>

                <Alert>
                  <Calculator className="h-4 w-4" />
                  <AlertDescription>
                    O sistema calculou automaticamente a <strong>data de vencimento</strong> e o <strong>resultado de conformidade</strong> para cada linha válida.
                  </AlertDescription>
                </Alert>

                <ScrollArea className="flex-1 border rounded-md">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-12">Linha</TableHead>
                        <TableHead className="w-12">Status</TableHead>
                        <TableHead>Código</TableHead>
                        <TableHead>Data Cal.</TableHead>
                        <TableHead>Vencimento</TableHead>
                        <TableHead className="text-right">Erro</TableHead>
                        <TableHead className="text-right">Incerteza</TableHead>
                        <TableHead className="text-right">EMA</TableHead>
                        <TableHead>Resultado</TableHead>
                        <TableHead>Laboratório</TableHead>
                        <TableHead>Certificado</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {parsedData.map((item, index) => (
                        <TableRow 
                          key={index} 
                          className={!item.valid ? 'bg-red-50 dark:bg-red-950/20' : item.warning ? 'bg-yellow-50 dark:bg-yellow-950/20' : ''}
                        >
                          <TableCell className="font-mono text-xs">{item.rowNumber}</TableCell>
                          <TableCell>
                            {item.valid ? (
                              <CheckCircle2 className="w-4 h-4 text-green-600" />
                            ) : (
                              <X className="w-4 h-4 text-red-600" />
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col">
                              <span className="font-medium">{item.codigo}</span>
                              {item.instrumentoNome && (
                                <span className="text-xs text-muted-foreground">{item.instrumentoNome}</span>
                              )}
                              {item.error && (
                                <span className="text-xs text-red-600">{item.error}</span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-sm">
                            {item.dataCalibracao ? formatDate(item.dataCalibracao) : '-'}
                          </TableCell>
                          <TableCell className="text-sm">
                            {item.dataVencimento ? (
                              <span className={item.dataVencimentoOrigem === 'planilha' ? 'text-blue-600 font-medium' : 'text-green-600 font-medium'}>
                                {formatDate(item.dataVencimento)}
                                <span className="text-xs text-muted-foreground ml-1">
                                  {item.dataVencimentoOrigem === 'planilha' ? '(📋)' : item.periodicidadeMeses ? `(+${item.periodicidadeMeses}m)` : ''}
                                </span>
                              </span>
                            ) : (
                              <span className="text-muted-foreground">-</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-mono text-sm">
                            {item.erro !== null ? item.erro : '-'}
                          </TableCell>
                          <TableCell className="text-right font-mono text-sm">
                            {item.incerteza !== null ? item.incerteza : '-'}
                          </TableCell>
                          <TableCell className="text-right font-mono text-sm">
                            {item.ema !== null ? item.ema : '-'}
                          </TableCell>
                          <TableCell>
                            {item.resultadoCalculado === 'conforme' ? (
                              <Badge className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400">
                                Conforme
                              </Badge>
                            ) : item.resultadoCalculado === 'nao_conforme' ? (
                              <Badge className="bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400">
                                Não conforme
                              </Badge>
                            ) : (
                              <span className="text-muted-foreground">-</span>
                            )}
                          </TableCell>
                          <TableCell className="text-sm">{item.laboratorio || '-'}</TableCell>
                          <TableCell className="text-sm font-mono">{item.certificado || '-'}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </ScrollArea>

                <DialogFooter className="gap-2">
                  <Button variant="outline" onClick={resetState}>
                    Cancelar
                  </Button>
                  <Button 
                    onClick={handleImport} 
                    disabled={validCount === 0 || isLoading}
                  >
                    {isLoading ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                        Importando...
                      </>
                    ) : (
                      <>
                        <Upload className="w-4 h-4 mr-2" />
                        Importar {validCount} calibração(ões)
                      </>
                    )}
                  </Button>
                </DialogFooter>
              </div>
            )}
          </>
        )}

        {isLoading && parsedData.length === 0 && (
          <div className="flex items-center justify-center py-8">
            <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
