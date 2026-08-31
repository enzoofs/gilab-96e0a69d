import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { mapCalibrationColumns, readFormattedCell } from '@/lib/calibrationImportMapping';

describe('mapeamento da importação de calibrações', () => {
  it('mantém certificado e incerteza vinculados aos próprios cabeçalhos, independentemente da posição', () => {
    const rows = [
      ['Incerteza', 'EMA', 'Certificado', 'Erro', 'Data Vencimento', 'Código', 'Resultado', 'Data Calibração'],
      [0.002, 0.015, 'CERT-TESTE-001', 0.004, '2027-08-31', 'DB-MC 144', 'conforme', '2026-08-31'],
    ];
    const worksheet = XLSX.utils.aoa_to_sheet(rows);
    const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as unknown[][];
    const columns = mapCalibrationColumns(jsonData[0]);

    expect(jsonData[1][columns.codigo]).toBe('DB-MC 144');
    expect(jsonData[1][columns.incerteza]).toBe(0.002);
    expect(readFormattedCell(worksheet, 1, columns.certificado)).toBe('CERT-TESTE-001');
    expect(columns.certificado).not.toBe(columns.incerteza);
    expect(columns.certificado).not.toBe(columns.erro);
  });

  it.each(['certificado', 'N° Certificado', 'Nº Certificado', 'numero certificado', 'Número do Certificado'])(
    'reconhece o cabeçalho equivalente "%s"',
    header => {
      expect(mapCalibrationColumns(['Incerteza', header]).certificado).toBe(1);
    },
  );
});