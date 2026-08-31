import * as XLSX from 'xlsx';

export type CalibrationImportField =
  | 'codigo'
  | 'dataCalibracao'
  | 'erro'
  | 'incerteza'
  | 'laboratorio'
  | 'certificado'
  | 'observacoes'
  | 'custo'
  | 'resultado'
  | 'responsavel';

const HEADER_ALIASES: Record<CalibrationImportField, string[]> = {
  codigo: ['codigo', 'tag', 'instrumento'],
  dataCalibracao: ['datacalibracao', 'data calibracao', 'data de calibracao', 'data'],
  erro: ['erro'],
  incerteza: ['incerteza'],
  laboratorio: ['laboratorio', 'lab'],
  certificado: [
    'certificado',
    'n certificado',
    'no certificado',
    'numero certificado',
    'numero do certificado',
    'numerocertificado',
    'ncertificado',
    'cert',
  ],
  observacoes: ['observacoes', 'observacao', 'observ', 'obs', 'notas'],
  custo: ['custo', 'valor', 'preco'],
  resultado: ['resultado', 'conformidade'],
  responsavel: ['responsavel', 'resp'],
};

export function normalizeCalibrationHeader(value: unknown): string {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[º°]/g, 'o')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function mapCalibrationColumns(headerRow: unknown[]): Record<CalibrationImportField, number> {
  const normalizedHeaders = headerRow.map(normalizeCalibrationHeader);
  const entries = (Object.keys(HEADER_ALIASES) as CalibrationImportField[]).map(field => {
    const aliases = HEADER_ALIASES[field].map(normalizeCalibrationHeader);
    return [field, normalizedHeaders.findIndex(header => aliases.includes(header))];
  });

  return Object.fromEntries(entries) as Record<CalibrationImportField, number>;
}

export function readFormattedCell(
  worksheet: XLSX.WorkSheet,
  rowIndex: number,
  columnIndex: number,
): string {
  if (columnIndex < 0) return '';
  const address = XLSX.utils.encode_cell({ r: rowIndex, c: columnIndex });
  const cell = worksheet[address];
  return cell ? XLSX.utils.format_cell(cell).trim() : '';
}