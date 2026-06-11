import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { getCalibrations, getInstrumentById, getLocationById, getInstrumentTypeById, getConfig } from '@/lib/storage';
import { calculateConformity, getCalibrationStatus, CALIBRATION_STATUS_CONFIG, isMesaInspecao, parseFaixaNumeric, calculateCriterioMesa, evaluateCriterioMesa } from '@/lib/calibration';
import type { Calibration, Instrument, InstrumentType, CalibrationResult } from '@/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, Calendar as CalendarIcon, Package, MapPin, User, Clock, ExternalLink, CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';
import { format, parseISO, differenceInDays } from 'date-fns';
import { ptBR } from 'date-fns/locale';

export default function CalibrationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [calibration, setCalibration] = useState<Calibration | null>(null);
  const [instrument, setInstrument] = useState<Instrument | null>(null);
  const [instrumentType, setInstrumentType] = useState<InstrumentType | null>(null);

  useEffect(() => {
    if (id) {
      loadData();
    }
  }, [id]);

  const loadData = () => {
    if (!id) return;
    
    const calibrations = getCalibrations();
    const found = calibrations.find(c => c.id === id);
    
    if (found) {
      setCalibration(found);
      const inst = getInstrumentById(found.instrumentoId);
      if (inst) {
        setInstrument(inst);
        if (inst.tipoInstrumentoId) {
          setInstrumentType(getInstrumentTypeById(inst.tipoInstrumentoId) || null);
        }
      }
    }
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '-';
    try {
      return format(parseISO(dateStr), 'dd/MM/yyyy', { locale: ptBR });
    } catch {
      return dateStr;
    }
  };

  const formatDateTime = (dateStr: string) => {
    try {
      return format(parseISO(dateStr), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });
    } catch {
      return dateStr;
    }
  };

  if (!calibration) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center text-muted-foreground">
          <CalendarIcon className="w-12 h-12 mx-auto mb-4 opacity-50" />
          <p>Calibração não encontrada</p>
          <Button variant="link" onClick={() => navigate('/calibracoes')}>
            Voltar para lista
          </Button>
        </div>
      </div>
    );
  }

  // Normalize data
  const calibrationAny = calibration as unknown as Record<string, unknown>;
  const normalizedEma = calibration.ema ?? (calibrationAny['EMA'] as number | undefined);
  const normalizedErro = calibration.erro;
  const normalizedIncerteza = calibration.incerteza;
  const normalizedDataVencimento = calibration.dataVencimento || calibration.proximaCalibracao || (calibrationAny['datavencimento'] as string | undefined);
  
  // Calculate resultado if missing
  let displayResultado: CalibrationResult | undefined = calibration.resultado;
  if (!displayResultado && normalizedErro != null && normalizedIncerteza != null && normalizedEma != null && normalizedEma > 0) {
    displayResultado = calculateConformity(normalizedErro, normalizedIncerteza, normalizedEma);
  }

  // Calculate days to expiry
  let diasParaVencer: number | null = null;
  if (normalizedDataVencimento) {
    diasParaVencer = differenceInDays(parseISO(normalizedDataVencimento), new Date());
  }

  // Status badge
  const calibrationStatus = instrument ? getCalibrationStatus(instrument.id) : 'sem_calibracao';
  const statusConfig = CALIBRATION_STATUS_CONFIG[calibrationStatus];

  const locationName = instrument?.localAtualId 
    ? getLocationById(instrument.localAtualId)?.nome || '-'
    : '-';

  const getResultBadge = (resultado: CalibrationResult) => {
    if (resultado === 'conforme') {
      return (
        <Badge className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400">
          <CheckCircle2 className="w-3 h-3 mr-1" />
          Conforme
        </Badge>
      );
    }
    return (
      <Badge className="bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400">
        <XCircle className="w-3 h-3 mr-1" />
        Não conforme
      </Badge>
    );
  };

  const getDaysText = () => {
    if (diasParaVencer === null) return '-';
    if (diasParaVencer < 0) {
      return <span className="text-red-600 font-medium">Vencida há {Math.abs(diasParaVencer)} dias</span>;
    }
    if (diasParaVencer === 0) {
      return <span className="text-red-600 font-medium">Vence hoje</span>;
    }
    if (diasParaVencer <= 30) {
      return <span className="text-yellow-600 font-medium">{diasParaVencer} dias para vencer</span>;
    }
    return <span className="text-green-600 font-medium">{diasParaVencer} dias para vencer</span>;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => navigate('/calibracoes')}>
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <div className="flex-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold">
              Calibração — <span className="font-mono">{instrument?.tag || '-'}</span>
            </h1>
            {displayResultado && getResultBadge(displayResultado)}
            <Badge className={statusConfig.className}>
              {statusConfig.icon} {statusConfig.label}
            </Badge>
          </div>
          <p className="text-muted-foreground">{instrument?.nome || '-'}</p>
        </div>
      </div>

      {/* Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Card 1: Instrumento vinculado */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Package className="w-5 h-5" />
              Instrumento Vinculado
            </CardTitle>
            <CardDescription>
              Informações do instrumento calibrado
            </CardDescription>
          </CardHeader>
          <CardContent>
            {instrument ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm text-muted-foreground">Código</p>
                    <p className="font-mono font-medium">{instrument.tag}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Nome</p>
                    <p className="font-medium">{instrument.nome}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Tipo</p>
                    <p className="font-medium">{instrumentType?.nome || instrument.categoria || '-'}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Unidade</p>
                    <p className="font-medium">{instrument.unidadeMedicao}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Faixa</p>
                    <p className="font-medium">{instrument.faixa || '-'}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Local Atual</p>
                    <div className="flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-muted-foreground" />
                      <span className="font-medium">{locationName}</span>
                    </div>
                  </div>
                </div>
                <div className="pt-2 border-t">
                  <Link 
                    to={`/instrumentos/${instrument.id}`}
                    className="text-sm text-primary hover:underline inline-flex items-center gap-1"
                  >
                    Ver detalhes do instrumento
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>
              </div>
            ) : (
              <p className="text-muted-foreground">Instrumento não encontrado</p>
            )}
          </CardContent>
        </Card>

        {/* Card 2: Dados da Calibração */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <CalendarIcon className="w-5 h-5" />
              Dados da Calibração
            </CardTitle>
            <CardDescription>
              Informações metrológicas e de validade
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-muted-foreground">Data de Calibração</p>
                <p className="font-medium">{formatDate(calibration.dataCalibracao)}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Data de Vencimento</p>
                <p className="font-medium">{formatDate(normalizedDataVencimento)}</p>
              </div>
              <div className="col-span-2">
                <p className="text-sm text-muted-foreground">Validade</p>
                <p className="font-medium">{getDaysText()}</p>
              </div>
            </div>

            {/* Dados metrológicos */}
            <div className="border rounded-lg p-4 space-y-3">
              <h4 className="font-medium flex items-center gap-2 text-sm">
                <AlertTriangle className="w-4 h-4" />
                Dados Metrológicos
              </h4>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">Erro</p>
                  <p className="font-mono font-medium">{normalizedErro != null ? normalizedErro : '-'}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Incerteza</p>
                  <p className="font-mono font-medium">{normalizedIncerteza != null ? normalizedIncerteza : '-'}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">EMA</p>
                  <p className="font-mono font-medium">{normalizedEma != null ? normalizedEma : '-'}</p>
                </div>
              </div>
              <div className="pt-2 border-t flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Resultado</span>
                {displayResultado ? getResultBadge(displayResultado) : <span>-</span>}
              </div>
              <p className="text-xs text-muted-foreground italic">
                Regra: |Erro| + Incerteza ≤ EMA → Conforme
              </p>
            </div>

            {/* CRITÉRIO DA MESA — exclusivo para Mesa de Inspeção */}
            {(() => {
              if (!isMesaInspecao(instrumentType)) return null;
              if (normalizedErro == null || normalizedIncerteza == null) return null;
              const faixaNum = parseFaixaNumeric(instrument?.faixa);
              if (!faixaNum) {
                return (
                  <div className="border rounded-lg p-4 space-y-2 border-yellow-300 bg-yellow-50 dark:bg-yellow-900/10">
                    <h4 className="font-medium text-sm">Critério da Mesa</h4>
                    <p className="text-xs text-yellow-800 dark:text-yellow-400">
                      Não foi possível calcular: faixa do instrumento inválida ou ausente.
                    </p>
                  </div>
                );
              }
              const erroTotal = Math.abs(normalizedErro) + normalizedIncerteza;
              const criterio = calculateCriterioMesa(normalizedErro, normalizedIncerteza, faixaNum)!;
              // Prioriza snapshot histórico; senão usa o valor configurado no Tipo
              const limiteSnapshot = calibration.limiteCriterioMesa;
              const limiteTipo = instrumentType?.criterioMesaMmPorM;
              const limite = limiteSnapshot ?? limiteTipo;
              if (limite == null) {
                return (
                  <div className="border rounded-lg p-4 space-y-2 border-yellow-300 bg-yellow-50 dark:bg-yellow-900/10">
                    <h4 className="font-medium text-sm">Critério da Mesa</h4>
                    <p className="text-xs text-yellow-800 dark:text-yellow-400">
                      Configure o <strong>Critério da Mesa (mm/m)</strong> no cadastro do Tipo de Instrumento para avaliar este indicador.
                    </p>
                  </div>
                );
              }
              const resultado = evaluateCriterioMesa(criterio, limite);
              const fmt = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 4 });
              return (
                <div className="border rounded-lg p-4 space-y-3">
                  <h4 className="font-medium flex items-center gap-2 text-sm">
                    <AlertTriangle className="w-4 h-4" />
                    Critério da Mesa
                    <Badge variant="outline" className="ml-2 text-[10px]">Indicador interno</Badge>
                  </h4>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-sm text-muted-foreground">Erro Total</p>
                      <p className="font-mono font-medium">{fmt(erroTotal)} {instrument?.unidadeMedicao || 'mm'}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Faixa</p>
                      <p className="font-mono font-medium">{fmt(faixaNum)} m</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Critério Calculado</p>
                      <p className="font-mono font-medium">{fmt(criterio)} mm/m</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Critério Configurado</p>
                      <p className="font-mono font-medium">{fmt(limite)} mm/m</p>
                    </div>
                  </div>
                  <div className="pt-2 border-t flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Resultado</span>
                    {resultado === 'conforme' ? (
                      <Badge className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400">
                        <CheckCircle2 className="w-3 h-3 mr-1" /> Conforme
                      </Badge>
                    ) : (
                      <Badge className="bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400">
                        <AlertTriangle className="w-3 h-3 mr-1" /> Acima do Limite Interno
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground italic">
                    Indicador complementar — não altera a aprovação metrológica oficial. Limite obtido do cadastro do Tipo de Instrumento.
                  </p>
                </div>
              );
            })()}

            {/* Laboratório e Certificado */}
            {(calibration.laboratorio || calibration.numeroCertificado) && (
              <div className="border rounded-lg p-4 space-y-3">
                <h4 className="font-medium text-sm">Informações do Certificado</h4>
                <div className="grid grid-cols-2 gap-4">
                  {calibration.laboratorio && (
                    <div>
                      <p className="text-sm text-muted-foreground">Laboratório</p>
                      <p className="font-medium">{calibration.laboratorio}</p>
                    </div>
                  )}
                  {calibration.numeroCertificado && (
                    <div>
                      <p className="text-sm text-muted-foreground">Nº Certificado</p>
                      <p className="font-mono font-medium">{calibration.numeroCertificado}</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Custo e Observações */}
            {(calibration.custo || calibration.observacoes) && (
              <div className="space-y-3">
                {calibration.custo && (
                  <div>
                    <p className="text-sm text-muted-foreground">Custo</p>
                    <p className="font-medium">R$ {calibration.custo.toFixed(2)}</p>
                  </div>
                )}
                {calibration.observacoes && (
                  <div>
                    <p className="text-sm text-muted-foreground mb-1">Observações</p>
                    <p className="text-sm bg-muted p-3 rounded-md">{calibration.observacoes}</p>
                  </div>
                )}
              </div>
            )}

            <div className="pt-4 border-t space-y-2 text-sm text-muted-foreground">
              <div className="flex items-center gap-2">
                <Clock className="w-3 h-3" />
                <span>Criado em: <span className="text-foreground">{formatDateTime(calibration.dataCriacao)}</span></span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
