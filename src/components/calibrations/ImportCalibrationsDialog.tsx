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
import { calculateConformity, calculateExpirationDate, buildCriterioMesaSnapshot } from '@/lib/calibration';
import { getConfig } from '@/lib/storage';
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
  dataVencimento?: string;
  periodicidadeMeses?: number;
  erro: number | null;
  incerteza: number | null;
  ema: number | null; // Sempre do tipo do instrumento
  resultadoCalculado?: CalibrationResult;
  resultadoOriginal?: string;
  laboratorio?: string;
  certificado?: string;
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
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[–—―]/g, "-")
    .replace(/[.,;:!?'"()[\]{}]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Parseia data flexível (YYYY-MM-DD, DD/MM/YYYY, número do Excel)
 */
function parseFlexibleDate(value: unknown): Date | null {
  if (!value) return null;
  
  if (typeof value === 'number') {
    const excelEpoch = new Date(1899, 11, 30);
    const date = new Date(excelEpoch.getTime() + value * 86400000);
    return isValid(date) ? date : null;
  }
  
  const str = String(value).trim();
  if (!str) return null;
  
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const d = parseISO(str);
    return isValid(d) ? d : null;
  }
  
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(str)) {
    const [day, month, year] = str.split('/').map(Number);
    const d = new Date(year, month - 1, day);
    return isValid(d) ? d : null;
  }
  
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
      // Versão em TEXTO de todas as células (raw:false usa o valor formatado da planilha).
      // Usada para campos que devem sempre ser string, como o N° Certificado.
      const textData = XLSX.utils.sheet_to_json(worksheet, { header: 1, raw: false, defval: '' }) as string[][];

      if (jsonData.length < 2) {
        setError('Planilha vazia ou sem dados válidos.');
        setIsLoading(false);
        return;
      }

      const headers = (jsonData[0] as string[]).map(h => 
        normalizeForMatch(String(h || ''))
      );

      // Find column indexes (EMA e datavencimento são ignorados — calculados automaticamente)
      const codigoIndex = findColumnIndex(headers, 'codigo', 'tag', 'instrumento');
      const dataCalibracaoIndex = findColumnIndex(headers, 'datacalibracao', 'data calibracao', 'data');
      const erroIndex = findColumnIndex(headers, 'erro');
      const incertezaIndex = findColumnIndex(headers, 'incerteza');
      const laboratorioIndex = findColumnIndex(headers, 'laboratorio', 'lab');
      const certificadoIndex = findColumnIndex(
        headers,
        'certificado',
        'n certificado',
        'no certificado',
        'n° certificado',
        'nº certificado',
        'numero certificado',
        'numerocertificado',
        'ncertificado',
        'cert',
      );
      const observacoesIndex = findColumnIndex(headers, 'observ', 'obs', 'notas');
      const custoIndex = findColumnIndex(headers, 'custo', 'valor', 'preco');
      const resultadoIndex = findColumnIndex(headers, 'resultado', 'conformidade');
      const responsavelIndex = findColumnIndex(headers, 'responsavel', 'resp');

      // Validate required columns
      const missingCols: string[] = [];
      if (codigoIndex === -1) missingCols.push('codigo');
      if (dataCalibracaoIndex === -1) missingCols.push('datacalibracao');
      if (erroIndex === -1) missingCols.push('erro');
      if (incertezaIndex === -1) missingCols.push('incerteza');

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

        const dataCalibracao = parseFlexibleDate(row[dataCalibracaoIndex]);
        const erro = parseFlexibleNumber(row[erroIndex]);
        const incerteza = parseFlexibleNumber(row[incertezaIndex]);
        const laboratorio = laboratorioIndex !== -1 ? String(row[laboratorioIndex] || '').trim() : undefined;
        // Certificado: sempre tratado como TEXTO (nunca Number/parseFloat/parseInt).
        // Usa o valor formatado da planilha (textData) para preservar zeros à esquerda,
        // pontos, hífens, barras e letras exatamente como informado.
        let certificado: string | undefined;
        if (certificadoIndex !== -1) {
          const textValue = String(textData[i]?.[certificadoIndex] ?? '').trim();
          const rawValue = row[certificadoIndex] == null ? '' : String(row[certificadoIndex]).trim();
          certificado = (textValue || rawValue) || undefined;
        }
        const observacoes = observacoesIndex !== -1 ? String(row[observacoesIndex] || '').trim() : undefined;
        const custo = custoIndex !== -1 ? parseFlexibleNumber(row[custoIndex]) : undefined;
        const resultadoOriginal = resultadoIndex !== -1 ? String(row[resultadoIndex] || '').trim().toLowerCase() : undefined;
        const responsavel = responsavelIndex !== -1 ? String(row[responsavelIndex] || '').trim() : undefined;

        // Obter EMA e periodicidade do tipo do instrumento
        let ema: number | null = null;
        let periodicidadeMeses: number | undefined;
        let dataVencimento: string | undefined;
        
        if (instrument) {
          const tipo = instrument.tipoInstrumentoId ? getInstrumentTypeById(instrument.tipoInstrumentoId) : null;
          if (tipo) {
            ema = tipo.erroMaximoAdmissivel ?? null;
            if (tipo.periodicidadeCalibracaoMeses && dataCalibracao) {
              periodicidadeMeses = tipo.periodicidadeCalibracaoMeses;
              const vencimento = calculateExpirationDate(dataCalibracao, periodicidadeMeses);
              dataVencimento = vencimento.toISOString();
            }
          }
        }

        // Determine resultado
        let resultadoCalculado: CalibrationResult | undefined;
        if (resultadoOriginal) {
          const normalized = normalizeForMatch(resultadoOriginal);
          if (normalized === 'conforme' || normalized === 'ok' || normalized === 'aprovado') {
            resultadoCalculado = 'conforme';
          } else if (normalized.includes('nao') || normalized === 'reprovado' || normalized === 'falha') {
            resultadoCalculado = 'nao_conforme';
          }
        }
        if (!resultadoCalculado && erro !== null && incerteza !== null && ema !== null && ema > 0) {
          resultadoCalculado = calculateConformity(erro, incerteza, ema);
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
        } else if (erro === null || incerteza === null) {
          valid = false;
          errorMsg = 'Erro e Incerteza são obrigatórios';
        } else if (ema === null || ema <= 0) {
          valid = false;
          errorMsg = 'O tipo do instrumento não possui EMA configurado';
        } else if (!dataVencimento) {
          valid = false;
          errorMsg = 'Instrumento sem periodicidade definida no tipo';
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

    invalidData.slice(0, 10).forEach(item => {
      erros.push(`Linha ${item.rowNumber}: ${item.error}`);
    });

    const calibrationsToSave: Calibration[] = [];

    for (const item of validData) {
      if (!item.instrumentoId || !item.dataVencimento) continue;

      const inst = getInstrumentById(item.instrumentoId);
      const tipo = inst?.tipoInstrumentoId ? getInstrumentTypeById(inst.tipoInstrumentoId) : null;
      const criterioSnapshot = buildCriterioMesaSnapshot({
        erro: item.erro,
        incerteza: item.incerteza,
        instrumentType: tipo,
        faixa: inst?.faixa,
      });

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
        ...(criterioSnapshot ? {
          criterioMesa: criterioSnapshot.criterioMesa,
          limiteCriterioMesa: criterioSnapshot.limiteCriterioMesa,
          criterioMesaConforme: criterioSnapshot.criterioMesaConforme,
        } : {}),
      };

      calibrationsToSave.push(calibration);
      vinculos.push(`${item.codigo} → ${format(parseISO(item.dataCalibracao), 'dd/MM/yyyy')} 🔢 (${item.resultadoCalculado === 'conforme' ? '✓' : '✗'})`);
    }

    const saveResult = addCalibrationsBatch(calibrationsToSave);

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
      ['codigo', 'datacalibracao', 'erro', 'incerteza', 'resultado', 'laboratorio', 'certificado', 'observacoes', 'custo', 'responsavel'],
      ['DB-MC 144', '2025-12-15', '0.004', '0.002', '', 'LabCal MG', 'CERT-2025-991', 'Ajuste OK', '350', 'João Silva'],
      ['PAQU-001', '2025-11-20', '0.001', '0.0005', 'conforme', '', '', '', '500', ''],
      ['', '', '', '', '', '', '', '', '', ''],
      ['NOTA:', 'EMA e vencimento são calculados automaticamente com base no tipo do instrumento.', '', '', '', '', '', '', '', ''],
    ];

    const ws = XLSX.utils.aoa_to_sheet(template);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Calibracoes');
    XLSX.writeFile(wb, 'modelo_importacao_calibracoes.xlsx');
    toast.success('Modelo baixado com sucesso!');
  };

  const handleExportErrors = () => {
    const invalidData = parsedData.filter(p => !p.valid);
    if (invalidData.length === 0) return;

    const rows = [
      ['Linha', 'Código', 'Data Calibração', 'Erro', 'Incerteza', 'Motivo do Erro'],
      ...invalidData.map(item => [
        item.rowNumber,
        item.codigo || '',
        item.dataCalibracao ? formatDate(item.dataCalibracao) : '',
        item.erro !== null ? item.erro : '',
        item.incerteza !== null ? item.incerteza : '',
        item.error || '',
      ]),
    ];

    const ws = XLSX.utils.aoa_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Erros');
    const dateStr = format(new Date(), 'yyyy-MM-dd');
    XLSX.writeFile(wb, `erros_importacao_calibracoes_${dateStr}.xlsx`);
    toast.success(`${invalidData.length} erro(s) exportado(s)`);
  };

  const handleClose = () => {
    resetState();
    onOpenChange(false);
    if (importResult && importResult.calibracoesCriadas > 0) {
      onSuccess();
    }
  };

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
            Importe calibrações via planilha Excel/CSV. EMA e data de vencimento são calculados automaticamente a partir do tipo do instrumento.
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
                    <strong>Colunas obrigatórias:</strong> codigo, datacalibracao, erro, incerteza
                    <br />
                    <strong>Opcionais:</strong> resultado, laboratorio, certificado, observacoes, custo, responsavel
                    <br />
                    EMA e vencimento são calculados automaticamente com base no tipo do instrumento. Se resultado não for informado, será calculado como |erro| + incerteza ≤ EMA.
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
                    O sistema calculou automaticamente o <strong>EMA</strong>, a <strong>data de vencimento</strong> e o <strong>resultado de conformidade</strong> a partir do tipo do instrumento.
                  </AlertDescription>
                </Alert>

                <ScrollArea className="flex-1 border rounded-md">
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-12 whitespace-nowrap">Linha</TableHead>
                          <TableHead className="w-12 whitespace-nowrap">Status</TableHead>
                          <TableHead className="whitespace-nowrap">Código</TableHead>
                          <TableHead className="whitespace-nowrap">N° Certificado</TableHead>
                          <TableHead className="whitespace-nowrap">Data Cal.</TableHead>
                          <TableHead className="whitespace-nowrap">Vencimento</TableHead>
                          <TableHead className="text-right whitespace-nowrap">Erro</TableHead>
                          <TableHead className="text-right whitespace-nowrap">Incerteza</TableHead>
                          <TableHead className="text-right whitespace-nowrap">EMA</TableHead>
                          <TableHead className="whitespace-nowrap">Resultado</TableHead>
                          <TableHead className="whitespace-nowrap">Laboratório</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {parsedData.filter(p => p.valid).map((item, index) => (
                          <TableRow 
                            key={index} 
                            className={item.warning ? 'bg-yellow-50 dark:bg-yellow-950/20' : ''}
                          >
                            <TableCell className="font-mono text-xs">{item.rowNumber}</TableCell>
                            <TableCell>
                              <CheckCircle2 className="w-4 h-4 text-green-600" />
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-col">
                                <span className="font-medium whitespace-nowrap">{item.codigo}</span>
                                {item.instrumentoNome && (
                                  <span className="text-xs text-muted-foreground whitespace-nowrap">{item.instrumentoNome}</span>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className="text-sm font-mono whitespace-nowrap">
                              {item.certificado ? item.certificado : <span className="text-muted-foreground">-</span>}
                            </TableCell>
                            <TableCell className="text-sm whitespace-nowrap">
                              {item.dataCalibracao ? formatDate(item.dataCalibracao) : '-'}
                            </TableCell>
                            <TableCell className="text-sm whitespace-nowrap">
                              {item.dataVencimento ? (
                                <span className="text-green-600 font-medium">
                                  {formatDate(item.dataVencimento)}
                                  {item.periodicidadeMeses && (
                                    <span className="text-xs text-muted-foreground ml-1">
                                      (+{item.periodicidadeMeses}m)
                                    </span>
                                  )}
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
                            <TableCell className="text-sm whitespace-nowrap">{item.laboratorio || '-'}</TableCell>
                            <TableCell className="text-sm font-mono whitespace-nowrap">{item.certificado || '-'}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </ScrollArea>

                {/* Painel detalhado de erros */}
                {invalidCount > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="font-medium text-sm text-destructive flex items-center gap-1">
                        <AlertCircle className="w-4 h-4" />
                        Detalhes das linhas inválidas ({invalidCount})
                      </h4>
                      <Button variant="outline" size="sm" onClick={handleExportErrors}>
                        <Download className="w-4 h-4 mr-1" />
                        Exportar erros
                      </Button>
                    </div>
                    <div className="border border-destructive/30 rounded-md max-h-[250px] overflow-auto">
                      <Table>
                        <TableHeader className="sticky top-0 bg-background z-10">
                          <TableRow>
                            <TableHead className="whitespace-nowrap w-16">Linha</TableHead>
                            <TableHead className="whitespace-nowrap">Código</TableHead>
                            <TableHead className="whitespace-nowrap">Data Cal.</TableHead>
                            <TableHead className="whitespace-nowrap text-right">Erro</TableHead>
                            <TableHead className="whitespace-nowrap text-right">Incerteza</TableHead>
                            <TableHead className="whitespace-nowrap min-w-[200px]">⚠️ Motivo</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {parsedData.filter(p => !p.valid).map((item, index) => (
                            <TableRow key={index} className="bg-destructive/5">
                              <TableCell className="font-mono text-xs">{item.rowNumber}</TableCell>
                              <TableCell className="font-medium whitespace-nowrap">{item.codigo || '-'}</TableCell>
                              <TableCell className="text-sm whitespace-nowrap">
                                {item.dataCalibracao ? formatDate(item.dataCalibracao) : '-'}
                              </TableCell>
                              <TableCell className="text-right font-mono text-sm">
                                {item.erro !== null ? item.erro : '-'}
                              </TableCell>
                              <TableCell className="text-right font-mono text-sm">
                                {item.incerteza !== null ? item.incerteza : '-'}
                              </TableCell>
                              <TableCell className="text-sm text-destructive font-medium">
                                ❌ {item.error}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                )}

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
