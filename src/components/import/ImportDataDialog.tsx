import { useState, useRef } from 'react';
import * as XLSX from 'xlsx';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Upload, FileSpreadsheet, AlertCircle, CheckCircle2, X, MapPin, Package, Download } from 'lucide-react';
import { 
  getInstrumentByTag, 
  addInstrumentsBatch, 
  generateId, 
  getLocations, 
  addLog, 
  addLocation,
  getLocationByNameAndType,
  downloadBackup,
  addCalibration,
  getInstruments,
  getInstrumentTypes,
  updateInstrument
} from '@/lib/storage';
import { markBackupOutdated } from '@/lib/backupStatus';
import { calculateConformity } from '@/lib/calibration';
import type { Instrument, InstrumentCategory, InstrumentStatus, MeasurementUnit, Location, LocationType, InstrumentTechnology, Calibration, CalibrationResult, InstrumentType } from '@/types';
import { getStatusBadgeProps } from '@/lib/instrumentStatus';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';

import type { ItemCategory } from '@/types';

interface ImportDataDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
  importCategory?: ItemCategory;
}

interface ParsedLocation {
  nome: string;
  tipo: string;
  descricao?: string;
  ativo: boolean;
  valid: boolean;
  error?: string;
  isDuplicate: boolean;
  rowNumber: number;
}

interface ParsedStatusResult {
  status: InstrumentStatus;
  valid: boolean;
  original: string;
  warning?: string;  // Aviso se usou fallback
}

/**
 * Parseia texto de status da planilha para o enum interno
 * Mapeia variações comuns (acentos, sinônimos, etc.)
 */
function parseInstrumentStatus(value: unknown): ParsedStatusResult {
  const raw = String(value || '').trim();
  if (!raw) {
    return { status: 'disponivel', valid: true, original: '', warning: undefined };
  }
  
  // Normalizar: lowercase, remover acentos, trocar espaços por underscore
  const normalized = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // Remove acentos
    .replace(/\s+/g, '_')            // Espaços para underscore
    .trim();
  
  // Mapeamento de variações para status válidos
  const statusMap: Record<string, InstrumentStatus> = {
    // disponivel
    'disponivel': 'disponivel',
    'livre': 'disponivel',
    'dispon': 'disponivel',
    'available': 'disponivel',
    'ok': 'disponivel',
    
    // em_uso
    'em_uso': 'em_uso',
    'uso': 'em_uso',
    'usando': 'em_uso',
    'em_trabalho': 'em_uso',
    'in_use': 'em_uso',
    'ocupado': 'em_uso',
    
    // calibracao
    'calibracao': 'calibracao',
    'calibrar': 'calibracao',
    'em_calibracao': 'calibracao',
    'calibration': 'calibracao',
    
    // manutencao
    'manutencao': 'manutencao',
    'manut': 'manutencao',
    'em_manutencao': 'manutencao',
    'reparo': 'manutencao',
    'maintenance': 'manutencao',
    'conserto': 'manutencao',
    
    // inativo
    'inativo': 'inativo',
    'baixa': 'inativo',
    'descartado': 'descartado',
    'desativado': 'inativo',
    'inactive': 'inativo',
    'fora_de_uso': 'inativo',
  };
  
  // Tentar match direto
  if (statusMap[normalized]) {
    return { status: statusMap[normalized], valid: true, original: raw };
  }
  
  // Tentar match parcial (contains)
  for (const [key, status] of Object.entries(statusMap)) {
    if (normalized.includes(key) || key.includes(normalized)) {
      return { status, valid: true, original: raw };
    }
  }
  
  // Status não reconhecido - usar fallback com aviso
  return { 
    status: 'disponivel', 
    valid: true,  // Linha ainda é válida, mas com aviso
    original: raw,
    warning: `Status "${raw}" não reconhecido → assumido "Disponível"`
  };
}

interface ParsedInstrument {
  codigo: string;
  descricao: string;
  tipo: string;
  tipoId?: string;            // ID do tipo encontrado
  tipoNome?: string;          // Nome do tipo vinculado
  tipoMatchWarning?: string;  // Aviso se tipo não encontrado
  statusRaw: string;          // Status original da planilha
  statusParsed: InstrumentStatus; // Status parseado
  statusWarning?: string;     // Aviso se status usou fallback
  local: string;
  faixa?: string;
  unidade?: string;
  tecnologia?: string;
  fabricante?: string;
  observacoes?: string;
  valid: boolean;
  error?: string;
  isDuplicate: boolean;
  localExists: boolean;
  rowNumber: number;
}

/**
 * Normaliza texto para matching robusto de tipos
 * - Remove acentos
 * - Trim e lowercase
 * - Colapsa múltiplos espaços
 * - Normaliza hífens/travessões para "-"
 * - Remove pontuação não essencial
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
 * Cria índice de tipos por chave normalizada
 */
function createTypeIndex(types: InstrumentType[]): Map<string, { id: string; nome: string }> {
  const index = new Map<string, { id: string; nome: string }>();
  for (const type of types) {
    const key = normalizeForMatch(type.nome);
    index.set(key, { id: type.id, nome: type.nome });
  }
  return index;
}

/**
 * Tenta encontrar tipo por match parcial (contains)
 * Retorna apenas se houver exatamente 1 candidato
 */
function findTypeByPartialMatch(
  normalizedInput: string, 
  typeIndex: Map<string, { id: string; nome: string }>
): { id: string; nome: string } | null {
  const candidates: { id: string; nome: string }[] = [];
  
  for (const [key, type] of typeIndex) {
    if (key.includes(normalizedInput) || normalizedInput.includes(key)) {
      candidates.push(type);
    }
  }
  
  // Retorna apenas se houver exatamente 1 candidato (não ambíguo)
  return candidates.length === 1 ? candidates[0] : null;
}

interface ImportResult {
  locaisCriados: number;
  instrumentosCriados: number;
  instrumentosFalharam: number;
  erros: string[];
  storageKey: string;
  totalRegistros: number;
}

const VALID_CATEGORIES: InstrumentCategory[] = ['dimensional', 'massa', 'pressao', 'temperatura', 'torque', 'eletrico', 'outro'];
const VALID_STATUSES: InstrumentStatus[] = ['disponivel', 'em_uso', 'calibracao', 'manutencao', 'inativo'];
const VALID_LOCATION_TYPES: LocationType[] = ['maquina', 'setor', 'pessoa'];

/**
 * Normaliza tipo de local para matching robusto
 * - Trim, lowercase, remove acentos
 * - Aceita variações comuns (Máquina, PESSOA, etc.)
 */
function normalizeLocationType(value: string): LocationType | null {
  if (!value) return null;
  
  const normalized = value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, ''); // Remove acentos
  
  // Mapeamento de variações para tipos válidos
  const typeMap: Record<string, LocationType> = {
    'maquina': 'maquina',
    'máquina': 'maquina',
    'machine': 'maquina',
    'equipamento': 'maquina',
    'setor': 'setor',
    'sector': 'setor',
    'departamento': 'setor',
    'area': 'setor',
    'pessoa': 'pessoa',
    'person': 'pessoa',
    'colaborador': 'pessoa',
    'funcionario': 'pessoa',
    'operador': 'pessoa',
  };
  
  return typeMap[normalized] || null;
}

const CATEGORY_LABELS: Record<ItemCategory, string> = {
  instrumento: 'Instrumento',
  balanca: 'Balança',
  amperimetro: 'Amperímetro',
  maquina: 'Máquina',
};

export default function ImportDataDialog({ open, onOpenChange, onSuccess, importCategory = 'instrumento' }: ImportDataDialogProps) {
  const { user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [parsedLocations, setParsedLocations] = useState<ParsedLocation[]>([]);
  const [parsedInstruments, setParsedInstruments] = useState<ParsedInstrument[]>([]);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('locais');
  const [importResult, setImportResult] = useState<ImportResult | null>(null);

  const resetState = () => {
    setParsedLocations([]);
    setParsedInstruments([]);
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

  const parseLocationsSheet = (worksheet: XLSX.WorkSheet): ParsedLocation[] => {
    const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as unknown[][];
    
    if (jsonData.length < 2) return [];
    
    const headers = (jsonData[0] as string[]).map(h => String(h || '').toLowerCase().trim());
    
    const nomeIndex = findColumnIndex(headers, 'nome');
    const tipoIndex = findColumnIndex(headers, 'tipo');
    const descricaoIndex = findColumnIndex(headers, 'descricao', 'descrição');
    const ativoIndex = findColumnIndex(headers, 'ativo');
    
    if (nomeIndex === -1) {
      return [];
    }
    
    const parsed: ParsedLocation[] = [];
    const seenNames = new Set<string>();
    
    for (let i = 1; i < jsonData.length; i++) {
      const row = jsonData[i] as (string | number | boolean | undefined)[];
      const nome = String(row[nomeIndex] || '').trim();
      
      if (!nome) continue;
      
      // Normalizar tipo com função robusta
      const tipoRaw = tipoIndex !== -1 ? String(row[tipoIndex] || 'setor').trim() : 'setor';
      const tipoNormalized = normalizeLocationType(tipoRaw);
      const tipo = tipoNormalized || tipoRaw.toLowerCase(); // Usa normalizado ou original para erro
      
      const descricao = descricaoIndex !== -1 ? String(row[descricaoIndex] || '').trim() : undefined;
      const ativoRaw = ativoIndex !== -1 ? row[ativoIndex] : true;
      const ativo = ativoRaw === true || ativoRaw === 'true' || ativoRaw === 'sim' || ativoRaw === 1;
      
      const nameKey = `${nome.toLowerCase()}_${tipo}`;
      const isDuplicateInSheet = seenNames.has(nameKey);
      seenNames.add(nameKey);
      
      const existsInSystem = tipoNormalized ? !!getLocationByNameAndType(nome, tipoNormalized) : false;
      
      let valid = true;
      let errorMsg = '';
      
      if (isDuplicateInSheet) {
        valid = false;
        errorMsg = 'Duplicado na planilha';
      } else if (existsInSystem) {
        valid = false;
        errorMsg = 'Já existe no sistema';
      } else if (!tipoNormalized) {
        valid = false;
        errorMsg = `Tipo inválido: "${tipoRaw}" (use: maquina, setor, pessoa)`;
      }
      
      parsed.push({
        nome,
        tipo,
        descricao,
        ativo,
        valid,
        error: errorMsg,
        isDuplicate: isDuplicateInSheet || existsInSystem,
        rowNumber: i + 1,
      });
    }
    
    return parsed;
  };

  const parseInstrumentsSheet = (worksheet: XLSX.WorkSheet, newLocationNames: string[]): ParsedInstrument[] => {
    const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as unknown[][];
    
    if (jsonData.length < 2) return [];
    
    const headers = (jsonData[0] as string[]).map(h => String(h || '').toLowerCase().trim());
    
    const codigoIndex = findColumnIndex(headers, 'codigo', 'código', 'tag');
    const descricaoIndex = findColumnIndex(headers, 'descricao', 'descrição', 'nome');
    const tipoIndex = findColumnIndex(headers, 'tipo');
    const statusIndex = findColumnIndex(headers, 'status');
    const localIndex = findColumnIndex(headers, 'local', 'maquina', 'máquina', 'setor');
    const faixaIndex = findColumnIndex(headers, 'faixa', 'range');
    const unidadeIndex = findColumnIndex(headers, 'unidade', 'unit');
    const tecnologiaIndex = findColumnIndex(headers, 'tecnologia', 'tech');
    const fabricanteIndex = findColumnIndex(headers, 'fabricante', 'marca', 'manufacturer');
    const observacoesIndex = findColumnIndex(headers, 'observ', 'obs', 'notas', 'notes');
    
    if (codigoIndex === -1 || descricaoIndex === -1) {
      return [];
    }
    
    const existingLocations = getLocations();
    const instrumentTypes = getInstrumentTypes().filter(t => t.ativo && (t.aplicavelPara === importCategory || t.aplicavelPara === 'todos' || !t.aplicavelPara));
    const typeIndex = createTypeIndex(instrumentTypes);
    const parsed: ParsedInstrument[] = [];
    const seenCodes = new Set<string>();
    
    for (let i = 1; i < jsonData.length; i++) {
      const row = jsonData[i] as (string | number | undefined)[];
      const codigo = String(row[codigoIndex] || '').trim().toUpperCase();
      const descricao = String(row[descricaoIndex] || '').trim();
      
      if (!codigo && !descricao) continue;
      
      const tipoRaw = tipoIndex !== -1 ? String(row[tipoIndex] || '').trim() : '';
      const statusRaw = statusIndex !== -1 ? row[statusIndex] : '';
      const parsedStatus = parseInstrumentStatus(statusRaw);
      const local = localIndex !== -1 ? String(row[localIndex] || '').trim() : '';
      const faixa = faixaIndex !== -1 ? String(row[faixaIndex] || '').trim() : undefined;
      const unidade = unidadeIndex !== -1 ? String(row[unidadeIndex] || '').trim() : undefined;
      const tecnologia = tecnologiaIndex !== -1 ? String(row[tecnologiaIndex] || '').toLowerCase().trim() : undefined;
      const fabricante = fabricanteIndex !== -1 ? String(row[fabricanteIndex] || '').trim() : undefined;
      const observacoes = observacoesIndex !== -1 ? String(row[observacoesIndex] || '').trim() : undefined;
      
      // Match tipo by name (normalized) com fallback para match parcial
      let tipoId: string | undefined;
      let tipoNome: string | undefined;
      let tipoMatchWarning: string | undefined;
      
      if (tipoRaw) {
        const normalizedTipo = normalizeForMatch(tipoRaw);
        
        // 1) Tentar match exato por chave normalizada
        const exactMatch = typeIndex.get(normalizedTipo);
        
        if (exactMatch) {
          tipoId = exactMatch.id;
          tipoNome = exactMatch.nome;
        } else {
          // 2) Tentar match parcial (apenas se não ambíguo)
          const partialMatch = findTypeByPartialMatch(normalizedTipo, typeIndex);
          
          if (partialMatch) {
            tipoId = partialMatch.id;
            tipoNome = partialMatch.nome;
          } else {
            // 3) Tipo não encontrado
            tipoMatchWarning = `Tipo não encontrado: "${tipoRaw}"`;
          }
        }
      }
      
      const isDuplicateInSheet = seenCodes.has(codigo.toLowerCase());
      seenCodes.add(codigo.toLowerCase());
      
      const existingInstrument = getInstrumentByTag(codigo);
      const existsInSystem = !!existingInstrument;
      const isDeletedInSystem = existingInstrument?.deletado === true;
      
      // Check if local exists in system OR in the new locations being imported
      const localExistsInSystem = existingLocations.some(l => l.nome.toLowerCase() === local.toLowerCase());
      const localExistsInImport = newLocationNames.some(n => n.toLowerCase() === local.toLowerCase());
      const localExists = !local || localExistsInSystem || localExistsInImport;
      
      let valid = true;
      let errorMsg = '';
      
      if (!codigo) {
        valid = false;
        errorMsg = 'Código obrigatório';
      } else if (!descricao) {
        valid = false;
        errorMsg = 'Descrição obrigatória';
      } else if (isDuplicateInSheet) {
        valid = false;
        errorMsg = 'Código duplicado na planilha';
      } else if (existsInSystem && !isDeletedInSystem) {
        valid = false;
        errorMsg = 'Código já existe no sistema';
      } else if (existsInSystem && isDeletedInSystem) {
        // Will be restored during import
        errorMsg = '';
      } else if (!localExists && local) {
        valid = false;
        errorMsg = `Local "${local}" não encontrado`;
      }
      
      parsed.push({
        codigo,
        descricao,
        tipo: tipoRaw || 'outro',
        tipoId,
        tipoNome,
        tipoMatchWarning,
        statusRaw: parsedStatus.original,
        statusParsed: parsedStatus.status,
        statusWarning: parsedStatus.warning,
        local,
        faixa,
        unidade,
        tecnologia,
        fabricante,
        observacoes,
        valid,
        error: errorMsg,
        isDuplicate: isDuplicateInSheet || existsInSystem,
        localExists,
        rowNumber: i + 1,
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
      
      // Find sheets by name (case-insensitive)
      const sheetNames = workbook.SheetNames.map(s => s.toLowerCase());
      const locaisSheetIndex = sheetNames.findIndex(s => s.includes('loca') || s.includes('setor') || s.includes('maquina'));
      const instrumentosSheetIndex = sheetNames.findIndex(s => s.includes('instrumento') || s.includes('equipment'));
      
      let locationsSheet: XLSX.WorkSheet | null = null;
      let instrumentsSheet: XLSX.WorkSheet | null = null;
      
      // Try to find sheets by name, or use first two sheets
      if (locaisSheetIndex !== -1) {
        locationsSheet = workbook.Sheets[workbook.SheetNames[locaisSheetIndex]];
      }
      if (instrumentosSheetIndex !== -1) {
        instrumentsSheet = workbook.Sheets[workbook.SheetNames[instrumentosSheetIndex]];
      }
      
      // If not found by name, use positional logic
      if (!locationsSheet && !instrumentsSheet) {
        if (workbook.SheetNames.length >= 2) {
          locationsSheet = workbook.Sheets[workbook.SheetNames[0]];
          instrumentsSheet = workbook.Sheets[workbook.SheetNames[1]];
        } else if (workbook.SheetNames.length === 1) {
          // Single sheet - assume it's instruments only
          instrumentsSheet = workbook.Sheets[workbook.SheetNames[0]];
        }
      }
      
      // Parse locations first
      let parsedLocs: ParsedLocation[] = [];
      if (locationsSheet) {
        parsedLocs = parseLocationsSheet(locationsSheet);
      }
      
      // Get names of valid new locations for instrument validation
      const newLocationNames = parsedLocs.filter(l => l.valid).map(l => l.nome);
      
      // Parse instruments
      let parsedInsts: ParsedInstrument[] = [];
      if (instrumentsSheet) {
        parsedInsts = parseInstrumentsSheet(instrumentsSheet, newLocationNames);
      }
      
      if (parsedLocs.length === 0 && parsedInsts.length === 0) {
        setError('Nenhum dado válido encontrado. Verifique a estrutura da planilha.');
        setIsLoading(false);
        return;
      }
      
      setParsedLocations(parsedLocs);
      setParsedInstruments(parsedInsts);
      
      // Set active tab based on available data
      if (parsedLocs.length > 0) {
        setActiveTab('locais');
      } else {
        setActiveTab('instrumentos');
      }
      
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
    let locaisCriados = 0;
    const erros: string[] = [];
    
    // Map to store new location IDs by name
    const newLocationMap = new Map<string, string>();
    
    // 1. Create valid locations FIRST
    const validLocations = parsedLocations.filter(p => p.valid);
    for (const item of validLocations) {
      const id = generateId();
      const location: Location = {
        id,
        nome: item.nome,
        tipo: item.tipo as LocationType,
        descricao: item.descricao || '',
        ativo: item.ativo,
        dataCriacao: now,
        dataAtualizacao: now,
      };
      
      addLocation(location);
      newLocationMap.set(item.nome.toLowerCase(), id);
      locaisCriados++;
      
      addLog('local_criado', `Local "${item.nome}" criado via importação`, user.nome, user.id);
    }
    
    // Collect errors from invalid items
    const invalidLocations = parsedLocations.filter(p => !p.valid);
    invalidLocations.slice(0, 5).forEach(item => {
      erros.push(`Linha ${item.rowNumber} (Local): ${item.error}`);
    });
    
    // 2. Build valid instruments array
    const existingLocations = getLocations(); // Re-fetch to include newly created
    const validInstruments = parsedInstruments.filter(p => p.valid);
    const invalidInstruments = parsedInstruments.filter(p => !p.valid);
    
    // Collect errors from invalid instruments
    invalidInstruments.slice(0, 5).forEach(item => {
      erros.push(`Linha ${item.rowNumber} (Instrumento): ${item.error}`);
    });
    
    const instrumentsToSave: Instrument[] = [];
    let linkedTypesCount = 0;
    let failedTypesCount = 0;
    let restoredCount = 0;
    
    for (const item of validInstruments) {
      // Find location ID
      let localId: string | undefined;
      if (item.local) {
        // Check new locations first
        localId = newLocationMap.get(item.local.toLowerCase());
        if (!localId) {
          // Check existing locations
          const existingLoc = existingLocations.find(l => 
            l.nome.toLowerCase() === item.local.toLowerCase()
          );
          localId = existingLoc?.id;
        }
      }
      
      // Normalize category (fallback if no type matched)
      let categoria: InstrumentCategory = 'outro';
      const tipoLower = item.tipo.toLowerCase();
      if (VALID_CATEGORIES.includes(tipoLower as InstrumentCategory)) {
        categoria = tipoLower as InstrumentCategory;
      }
      
      // Use already parsed status from import preview
      const status: InstrumentStatus = item.statusParsed;
      
      // Normalize tecnologia (handle accents)
      let tecnologia: InstrumentTechnology | undefined;
      const tecnologiaLower = (item.tecnologia || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, ''); // Remove accents
      
      if (tecnologiaLower === 'analogico' || tecnologiaLower === 'analog') {
        tecnologia = 'analogico';
      } else if (tecnologiaLower === 'digital') {
        tecnologia = 'digital';
      }
      
      // Track type linking results
      if (item.tipoId) {
        linkedTypesCount++;
      } else if (item.tipo && item.tipo !== 'outro') {
        failedTypesCount++;
      }
      
      // Check if this is a deleted instrument being re-imported (restore it)
      const existingDeleted = getInstrumentByTag(item.codigo);
      if (existingDeleted && existingDeleted.deletado) {
        updateInstrument(existingDeleted.id, {
          nome: item.descricao,
          categoriaItem: importCategory,
          tipoInstrumentoId: item.tipoId || existingDeleted.tipoInstrumentoId,
          categoria,
          status,
          fabricante: item.fabricante || existingDeleted.fabricante,
          unidadeMedicao: (item.unidade as MeasurementUnit) || existingDeleted.unidadeMedicao,
          localAtualId: localId || existingDeleted.localAtualId,
          faixa: item.faixa || existingDeleted.faixa,
          tecnologia: tecnologia || existingDeleted.tecnologia,
          observacoes: item.observacoes || existingDeleted.observacoes,
          deletado: false,
          dataDelecao: undefined,
          deletadoPorUsuarioId: undefined,
          deletadoPorUsuarioNome: undefined,
          motivoDelecao: undefined,
        });
        addLog('instrumento_restaurado', `Instrumento "${item.codigo}" restaurado via importação`, user.nome, user.id, existingDeleted.id);
        restoredCount++;
        continue;
      }
      
      const instrument: Instrument = {
        id: generateId(),
        tag: item.codigo,
        nome: item.descricao,
        categoriaItem: importCategory,
        tipoInstrumentoId: item.tipoId || '',
        categoria,
        status,
        fabricante: item.fabricante || '',
        unidadeMedicao: (item.unidade as MeasurementUnit) || 'outro',
        localAtualId: localId,
        requerCalibracao: !!item.tipoId,
        faixa: item.faixa,
        tecnologia,
        observacoes: item.observacoes,
        dataCriacao: now,
        dataAtualizacao: now,
      };
      
      instrumentsToSave.push(instrument);
    }
    
    // 3. Save all instruments in batch
    const saveResult = addInstrumentsBatch(instrumentsToSave);
    
    // Log import summary
    addLog(
      'instrumentos_importados',
      `Importou ${saveResult.saved} instrumento(s) via planilha (${linkedTypesCount} com tipo vinculado, ${failedTypesCount} sem tipo${restoredCount > 0 ? `, ${restoredCount} restaurado(s)` : ''})`,
      user.nome,
      user.id
    );
    
    // Verify persistence
    const finalCount = getInstruments().length;
    
    // Check if save failed
    if (saveResult.saved !== saveResult.total) {
      erros.unshift(`⚠️ Falha ao salvar: esperado ${saveResult.total}, salvo ${saveResult.saved}`);
    }
    
    // Mark backup as outdated
    markBackupOutdated();
    
    setIsLoading(false);
    setImportResult({ 
      locaisCriados, 
      instrumentosCriados: saveResult.saved,
      instrumentosFalharam: invalidInstruments.length,
      erros,
      storageKey: 'app_instrumentos',
      totalRegistros: finalCount
    });
  };

  const handleDownloadBackup = () => {
    downloadBackup();
    toast.success('Backup baixado com sucesso!');
  };

  const handleClose = () => {
    resetState();
    onOpenChange(false);
    if (importResult) {
      onSuccess();
    }
  };

  // Statistics
  const validLocationsCount = parsedLocations.filter(p => p.valid).length;
  const invalidLocationsCount = parsedLocations.filter(p => !p.valid).length;
  const validInstrumentsCount = parsedInstruments.filter(p => p.valid).length;
  const invalidInstrumentsCount = parsedInstruments.filter(p => !p.valid).length;
  const totalValid = validLocationsCount + validInstrumentsCount;
  const hasData = parsedLocations.length > 0 || parsedInstruments.length > 0;

  return (
    <Dialog open={open} onOpenChange={(isOpen) => {
      if (!isOpen) resetState();
      onOpenChange(isOpen);
    }}>
      <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5" />
            Importar Dados via Planilha
          </DialogTitle>
          <DialogDescription>
            Importe locais e instrumentos a partir de uma planilha Excel ou CSV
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
            <div className="space-y-4">
              <Alert className="border-green-500 bg-green-500/10">
                <CheckCircle2 className="h-4 w-4 text-green-500" />
                <AlertDescription className="text-green-700 dark:text-green-400">
                  <strong>Importação concluída!</strong>
                  <ul className="mt-2 list-disc list-inside">
                    {importResult.locaisCriados > 0 && (
                      <li>{importResult.locaisCriados} local(is) criado(s)</li>
                    )}
                    {importResult.instrumentosCriados > 0 && (
                      <li>{importResult.instrumentosCriados} instrumento(s) importado(s)</li>
                    )}
                    {importResult.instrumentosFalharam > 0 && (
                      <li className="text-amber-600">{importResult.instrumentosFalharam} instrumento(s) inválido(s) descartado(s)</li>
                    )}
                  </ul>
                </AlertDescription>
              </Alert>
              
              {/* Storage confirmation */}
              <Alert className="border-blue-500 bg-blue-500/10">
                <Package className="h-4 w-4 text-blue-500" />
                <AlertDescription className="text-blue-700 dark:text-blue-400">
                  <strong>Instrumentos salvos em:</strong> <code className="bg-muted px-1 rounded">{importResult.storageKey}</code>
                  <span className="ml-2">({importResult.totalRegistros} registros totais)</span>
                </AlertDescription>
              </Alert>
              
              {/* Errors list */}
              {importResult.erros.length > 0 && (
                <Alert variant="destructive" className="bg-destructive/10">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>
                    <strong>Itens não importados:</strong>
                    <ul className="mt-2 text-sm space-y-1 max-h-32 overflow-y-auto">
                      {importResult.erros.map((erro, idx) => (
                        <li key={idx} className="text-xs">{erro}</li>
                      ))}
                    </ul>
                  </AlertDescription>
                </Alert>
              )}
              
              <Alert>
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  <strong>Recomendação:</strong> Baixe o backup agora para não perder os dados importados.
                </AlertDescription>
              </Alert>
              
              <div className="flex gap-2">
                <Button onClick={handleDownloadBackup} className="flex-1">
                  <Download className="w-4 h-4 mr-2" />
                  Baixar Backup
                </Button>
                <Button variant="outline" onClick={handleClose}>
                  Fechar
                </Button>
              </div>
            </div>
          )}

          {/* Upload Area */}
          {!hasData && !importResult && (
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
                <AlertDescription className="text-sm">
                  <strong>Formato esperado:</strong>
                  <div className="mt-2 space-y-2">
                    <div className="flex items-start gap-2">
                      <MapPin className="w-4 h-4 mt-0.5 text-muted-foreground" />
                      <div>
                        <strong>Aba "Locais":</strong> nome, tipo (maquina/setor/pessoa), descricao, ativo
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <Package className="w-4 h-4 mt-0.5 text-muted-foreground" />
                      <div>
                        <strong>Aba "Instrumentos":</strong> codigo, descricao, tipo, status, local, faixa, unidade, tecnologia
                      </div>
                    </div>
                  </div>
                </AlertDescription>
              </Alert>
            </div>
          )}

          {/* Preview Table */}
          {hasData && !importResult && (
            <div className="flex-1 flex flex-col overflow-hidden space-y-3">
              {/* Summary */}
              <div className="flex flex-wrap items-center gap-4 text-sm">
                {parsedLocations.length > 0 && (
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-muted-foreground" />
                    <span className="text-green-600 dark:text-green-400">
                      {validLocationsCount} local(is) válido(s)
                    </span>
                    {invalidLocationsCount > 0 && (
                      <span className="text-destructive">
                        / {invalidLocationsCount} inválido(s)
                      </span>
                    )}
                  </div>
                )}
                {parsedInstruments.length > 0 && (
                  <div className="flex items-center gap-2">
                    <Package className="h-4 w-4 text-muted-foreground" />
                    <span className="text-green-600 dark:text-green-400">
                      {validInstrumentsCount} instrumento(s) válido(s)
                    </span>
                    {invalidInstrumentsCount > 0 && (
                      <span className="text-destructive">
                        / {invalidInstrumentsCount} inválido(s)
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Tabs for preview */}
              <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="locais" className="flex items-center gap-2">
                    <MapPin className="h-4 w-4" />
                    Locais ({parsedLocations.length})
                  </TabsTrigger>
                  <TabsTrigger value="instrumentos" className="flex items-center gap-2">
                    <Package className="h-4 w-4" />
                    Instrumentos ({parsedInstruments.length})
                  </TabsTrigger>
                </TabsList>
                
                <TabsContent value="locais" className="flex-1 overflow-hidden mt-2">
                  {parsedLocations.length === 0 ? (
                    <div className="flex items-center justify-center h-32 text-muted-foreground">
                      Nenhum local encontrado na planilha
                    </div>
                  ) : (
                    <ScrollArea className="h-[280px] border rounded-md">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-[50px]">Status</TableHead>
                            <TableHead className="w-[50px]">Linha</TableHead>
                            <TableHead>Nome</TableHead>
                            <TableHead>Tipo</TableHead>
                            <TableHead>Ativo</TableHead>
                            <TableHead>Erro</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {parsedLocations.map((item, index) => (
                            <TableRow key={index} className={!item.valid ? 'bg-destructive/5' : ''}>
                              <TableCell>
                                {item.valid ? (
                                  <CheckCircle2 className="h-4 w-4 text-green-500" />
                                ) : (
                                  <X className="h-4 w-4 text-destructive" />
                                )}
                              </TableCell>
                              <TableCell className="text-muted-foreground text-xs">
                                {item.rowNumber}
                              </TableCell>
                              <TableCell className="font-medium">{item.nome}</TableCell>
                              <TableCell>
                                <Badge variant="outline">{item.tipo}</Badge>
                              </TableCell>
                              <TableCell>{item.ativo ? 'Sim' : 'Não'}</TableCell>
                              <TableCell className="text-destructive text-xs">{item.error}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </ScrollArea>
                  )}
                </TabsContent>
                
                <TabsContent value="instrumentos" className="flex-1 overflow-hidden mt-2">
                  {parsedInstruments.length === 0 ? (
                    <div className="flex items-center justify-center h-32 text-muted-foreground">
                      Nenhum instrumento encontrado na planilha
                    </div>
                  ) : (
                    <ScrollArea className="h-[280px] border rounded-md">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-[50px]">Valid.</TableHead>
                            <TableHead className="w-[50px]">Linha</TableHead>
                            <TableHead>Código</TableHead>
                            <TableHead>Descrição</TableHead>
                            <TableHead>Categoria</TableHead>
                            <TableHead>Status Instr.</TableHead>
                            <TableHead>Tipo</TableHead>
                            <TableHead>Local</TableHead>
                            <TableHead>Erro</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {parsedInstruments.map((item, index) => {
                            const statusBadge = getStatusBadgeProps(item.statusParsed);
                            return (
                              <TableRow key={index} className={!item.valid ? 'bg-destructive/5' : item.tipoMatchWarning || item.statusWarning ? 'bg-warning/5' : ''}>
                                <TableCell>
                                  {item.valid ? (
                                    <CheckCircle2 className="h-4 w-4 text-green-500" />
                                  ) : (
                                    <X className="h-4 w-4 text-destructive" />
                                  )}
                                </TableCell>
                                <TableCell className="text-muted-foreground text-xs">
                                  {item.rowNumber}
                                </TableCell>
                                <TableCell className="font-mono font-medium">{item.codigo}</TableCell>
                                <TableCell className="max-w-[150px] truncate">{item.descricao}</TableCell>
                                <TableCell>
                                  <Badge variant="outline" className="text-[10px] w-fit">
                                    {CATEGORY_LABELS[importCategory]}
                                  </Badge>
                                </TableCell>
                                <TableCell>
                                  <div className="flex flex-col gap-0.5">
                                    <Badge variant="outline" className={`text-[10px] w-fit ${statusBadge.className}`}>
                                      {statusBadge.label}
                                    </Badge>
                                    {item.statusWarning && (
                                      <span className="text-[9px] text-amber-600" title={item.statusWarning}>
                                        ⚠ {item.statusRaw || 'vazio'}
                                      </span>
                                    )}
                                  </div>
                                </TableCell>
                                <TableCell>
                                  <div className="flex flex-col gap-0.5">
                                    <span className="text-xs">{item.tipo || '-'}</span>
                                    {item.tipoId && item.tipoNome && (
                                      <Badge variant="outline" className="text-[10px] w-fit text-green-600 border-green-500/30">
                                        ✓ {item.tipoNome}
                                      </Badge>
                                    )}
                                    {item.tipoMatchWarning && (
                                      <Badge variant="outline" className="text-[10px] w-fit text-amber-600 border-amber-500/30">
                                        ⚠ Sem vínculo
                                      </Badge>
                                    )}
                                  </div>
                                </TableCell>
                                <TableCell>{item.local || '-'}</TableCell>
                                <TableCell className="text-destructive text-xs max-w-[120px] truncate">
                                  {item.error}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </ScrollArea>
                  )}
                </TabsContent>
              </Tabs>
            </div>
          )}
        </div>

        {/* Footer */}
        {!importResult && (
          <DialogFooter className="flex-shrink-0 pt-4 border-t">
            <Button variant="outline" onClick={handleClose}>
              Cancelar
            </Button>
            {hasData && (
              <>
                <Button variant="secondary" onClick={resetState}>
                  Selecionar outro arquivo
                </Button>
                <Button 
                  onClick={handleImport} 
                  disabled={totalValid === 0 || isLoading}
                >
                  {isLoading ? 'Importando...' : `Importar ${totalValid} item(s)`}
                </Button>
              </>
            )}
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
