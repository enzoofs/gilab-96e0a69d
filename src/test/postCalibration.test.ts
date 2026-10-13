import { beforeEach, describe, expect, it } from 'vitest';
import type { Instrument, Location } from '@/types';
import { applyPostCalibrationUpdate } from '@/lib/postCalibration';
import { getInstrumentById, getLocations, saveInstruments, saveLocations } from '@/lib/storage';

const makeInstrument = (status: Instrument['status'], localAtualId?: string): Instrument => ({
  id: 'instrument-1',
  tag: 'INS-001',
  nome: 'Instrumento de teste',
  categoriaItem: 'instrumento',
  fabricante: 'Fabricante',
  unidadeMedicao: 'mm',
  tipoInstrumentoId: 'type-1',
  requerCalibracao: true,
  status,
  localAtualId,
  dataCriacao: new Date().toISOString(),
  dataAtualizacao: new Date().toISOString(),
});

const makeLocation = (id: string, nome: string): Location => ({
  id,
  nome,
  tipo: 'setor',
  ativo: true,
  dataCriacao: new Date().toISOString(),
  dataAtualizacao: new Date().toISOString(),
});

describe('atualização após registro de calibração', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('libera um item em calibração e preserva seu local', () => {
    saveInstruments([makeInstrument('calibracao', 'lab-1')]);

    const result = applyPostCalibrationUpdate('instrument-1');

    expect(result.changed).toBe(true);
    expect(getInstrumentById('instrument-1')?.status).toBe('disponivel');
    expect(getInstrumentById('instrument-1')?.localAtualId).toBe('lab-1');
  });

  it('move item em uso para laboratório livre sem duplicar o local', () => {
    const existingLab = makeLocation('lab-livre-1', 'Laboratorio (Livre)');
    saveLocations([existingLab]);
    saveInstruments([makeInstrument('em_uso', 'maquina-1')]);

    const result = applyPostCalibrationUpdate('instrument-1');
    const locationsAfterFirstUpdate = getLocations();
    applyPostCalibrationUpdate('instrument-1');

    expect(result.localAlterado).toBe(true);
    expect(getInstrumentById('instrument-1')?.status).toBe('disponivel');
    expect(getInstrumentById('instrument-1')?.localAtualId).toBe(existingLab.id);
    expect(getInstrumentById('instrument-1')?.localizacao).toBe(existingLab.nome);
    expect(locationsAfterFirstUpdate).toHaveLength(1);
    expect(getLocations()).toHaveLength(1);
  });

  it.each<Instrument['status']>(['manutencao', 'inativo', 'descartado'])(
    'não altera item protegido com status %s',
    status => {
      saveInstruments([makeInstrument(status, 'original-location')]);

      const result = applyPostCalibrationUpdate('instrument-1');
      const instrument = getInstrumentById('instrument-1');

      expect(result.changed).toBe(false);
      expect(instrument?.status).toBe(status);
      expect(instrument?.localAtualId).toBe('original-location');
      expect(getLocations()).toHaveLength(0);
    },
  );

  it.each<Instrument['categoriaItem']>(['balanca', 'maquina'])(
    'não altera status nem local de %s',
    categoria => {
      saveInstruments([{ ...makeInstrument('em_uso', 'lab-x'), categoriaItem: categoria }]);
      const result = applyPostCalibrationUpdate('instrument-1');
      const instrument = getInstrumentById('instrument-1');
      expect(result.changed).toBe(false);
      expect(instrument?.status).toBe('em_uso');
      expect(instrument?.localAtualId).toBe('lab-x');
      expect(getLocations()).toHaveLength(0);
    },
  );
});
