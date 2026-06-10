import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { getInstrumentById, getLocationById, getExchangesByInstrument, getInstrumentTypeById, getCalibrationsByInstrument, getConfig } from '@/lib/storage';
import type { Instrument, Exchange, InstrumentStatus, InstrumentType, Calibration } from '@/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ArrowLeft, Package, MapPin, Clock, ArrowLeftRight, Ruler } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import ExchangeDialog from '@/components/exchanges/ExchangeDialog';
import { isMesaInspecao, getCriterioMesaForDisplay } from '@/lib/calibration';

const STATUS_CONFIG: Record<InstrumentStatus, { label: string; className: string }> = {
  disponivel: { label: 'Disponível', className: 'status-disponivel' },
  em_uso: { label: 'Em Uso', className: 'status-em-uso' },
  calibracao: { label: 'Calibração', className: 'status-manutencao' },
  manutencao: { label: 'Manutenção', className: 'status-manutencao' },
  inativo: { label: 'Inativo', className: 'status-inativo' },
  descartado: { label: 'Descartado', className: 'status-inativo' },
};

export default function InstrumentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [instrument, setInstrument] = useState<Instrument | null>(null);
  const [instrumentType, setInstrumentType] = useState<InstrumentType | null>(null);
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [calibrations, setCalibrations] = useState<Calibration[]>([]);
  const [isExchangeDialogOpen, setIsExchangeDialogOpen] = useState(false);

  const canEdit = user?.perfil === 'admin' || user?.perfil === 'operador';

  useEffect(() => {
    if (id) {
      loadData();
    }
  }, [id]);

  const loadData = () => {
    if (!id) return;
    
    const inst = getInstrumentById(id);
    if (inst) {
      setInstrument(inst);
      if (inst.tipoInstrumentoId) {
        setInstrumentType(getInstrumentTypeById(inst.tipoInstrumentoId) || null);
      }
      setExchanges(getExchangesByInstrument(id).sort((a, b) => 
        new Date(b.dataHora).getTime() - new Date(a.dataHora).getTime()
      ));
      setCalibrations(getCalibrationsByInstrument(id).sort((a, b) =>
        new Date(b.dataCalibracao).getTime() - new Date(a.dataCalibracao).getTime()
      ));
    }
  };

  if (!instrument) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center text-muted-foreground">
          <Package className="w-12 h-12 mx-auto mb-4 opacity-50" />
          <p>Instrumento não encontrado</p>
          <Button variant="link" onClick={() => navigate(-1)}>
            Voltar para lista
          </Button>
        </div>
      </div>
    );
  }

  const categoryRoute = instrument.categoriaItem === 'balanca' ? '/balancas' 
    : instrument.categoriaItem === 'amperimetro' ? '/amperimetros'
    : instrument.categoriaItem === 'maquina' ? '/afericoes-maquinas'
    : '/instrumentos';

  const locationName = instrument.localAtualId 
    ? getLocationById(instrument.localAtualId)?.nome || '-'
    : '-';

  const statusConfig = STATUS_CONFIG[instrument.status];
  const isDeleted = instrument.deletado === true;

  const formatDate = (dateString: string) => {
    return format(new Date(dateString), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });
  };

  const formatExitStatus = (status?: string) => {
    switch (status) {
      case 'disponivel': return 'Disponível';
      case 'calibracao': return 'Calibração';
      case 'manutencao': return 'Manutenção';
      default: return status || '-';
    }
  };

  return (
    <div className="space-y-6">
      {/* Deleted Banner */}
      {isDeleted && (
        <div className="bg-destructive/10 border border-destructive/30 rounded-lg p-4 flex items-center gap-3">
          <Badge variant="destructive" className="text-sm">EXCLUÍDO</Badge>
          <span className="text-sm text-destructive">
            Este instrumento foi excluído{instrument.motivoDelecao ? `: ${instrument.motivoDelecao}` : ''}. Edições estão bloqueadas.
          </span>
        </div>
      )}

      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => navigate(categoryRoute)}>
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <div className="flex-1">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold font-mono">{instrument.tag}</h1>
            <Badge className={statusConfig.className}>
              {statusConfig.label}
            </Badge>
            {isDeleted && <Badge variant="destructive">Excluído</Badge>}
          </div>
          <p className="text-muted-foreground">{instrument.nome}</p>
        </div>
        {canEdit && !isDeleted && (
          <Button onClick={() => setIsExchangeDialogOpen(true)}>
            <ArrowLeftRight className="w-4 h-4 mr-2" />
            Efetuar Troca
          </Button>
        )}
      </div>

      {/* Details Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-2">
              <Package className="w-4 h-4" />
              Tipo
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-lg font-medium capitalize">{instrumentType?.nome || instrument.categoria || '-'}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-2">
              <MapPin className="w-4 h-4" />
              Local Atual
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-lg font-medium">{locationName}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-2">
              <Clock className="w-4 h-4" />
              Última Atualização
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-lg font-medium">
              {formatDate(instrument.dataAtualizacao)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Critério da Mesa — apenas Mesas de Inspeção */}
      {isMesaInspecao(instrumentType) && (() => {
        const limiteAtual = getConfig().limiteCriterioMesaMmPorM ?? 0.030;
        const ultima = calibrations[0];
        const cm = ultima ? getCriterioMesaForDisplay({
          calibration: ultima,
          instrumentType,
          faixa: instrument.faixa,
          limiteAtual,
        }) : null;
        return (
          <Card className="border-l-4 border-l-primary">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Ruler className="w-4 h-4" />
                Critério da Mesa
              </CardTitle>
              <CardDescription>Indicador interno (não substitui a aprovação metrológica)</CardDescription>
            </CardHeader>
            <CardContent>
              {!cm ? (
                <p className="text-sm text-muted-foreground">Sem dados disponíveis</p>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                  <div>
                    <p className="text-muted-foreground">Última calibração</p>
                    <p className="font-medium">{format(parseISO(ultima!.dataCalibracao), 'dd/MM/yyyy', { locale: ptBR })}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Critério</p>
                    <p className="font-medium font-mono">{cm.criterio.toFixed(4)} mm/m</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Limite</p>
                    <p className="font-medium font-mono">{cm.limite} mm/m</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Resultado</p>
                    {cm.conforme ? (
                      <Badge className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400">🟢 Conforme</Badge>
                    ) : (
                      <Badge className="bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400">🟡 Acima do Limite Interno</Badge>
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        );
      })()}

      {/* Tabs */}
      <Tabs defaultValue="info" className="space-y-4">
        <TabsList>
          <TabsTrigger value="info">Informações</TabsTrigger>
          <TabsTrigger value="calibracoes">
            Calibrações ({calibrations.length})
          </TabsTrigger>
          <TabsTrigger value="history">
            Histórico de Trocas ({exchanges.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="info">
          <Card>
            <CardHeader>
              <CardTitle>Informações do Instrumento</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">Fabricante</p>
                  <p className="font-medium">{instrument.fabricante || '-'}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Modelo</p>
                  <p className="font-medium">{instrument.modelo || '-'}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Número de Série</p>
                  <p className="font-medium font-mono">{instrument.numeroSerie || '-'}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Unidade de Medição</p>
                  <p className="font-medium">{instrument.unidadeMedicao}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Faixa de Trabalho</p>
                  <p className="font-medium">{instrument.faixa || '-'}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Tecnologia</p>
                  <p className="font-medium">
                    {instrument.tecnologia === 'digital' ? 'Digital' : 
                     instrument.tecnologia === 'analogico' ? 'Analógico' : '-'}
                  </p>
                </div>
                <div className="col-span-2">
                  <p className="text-sm text-muted-foreground">Observações</p>
                  <p className="font-medium">{instrument.observacoes || 'Sem observações'}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="calibracoes">
          <Card>
            <CardHeader>
              <CardTitle>Histórico de Calibrações</CardTitle>
              <CardDescription>
                Todas as calibrações registradas{isMesaInspecao(instrumentType) ? ', incluindo Critério da Mesa' : ''}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {calibrations.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Clock className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <p>Nenhuma calibração registrada</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Data</TableHead>
                        <TableHead>Vencimento</TableHead>
                        <TableHead className="text-right">Erro</TableHead>
                        <TableHead className="text-right">Incerteza</TableHead>
                        <TableHead className="text-right">EMA</TableHead>
                        <TableHead>Resultado</TableHead>
                        {isMesaInspecao(instrumentType) && (
                          <>
                            <TableHead className="text-right">Critério Mesa</TableHead>
                            <TableHead className="text-right">Limite</TableHead>
                            <TableHead>Critério Resultado</TableHead>
                          </>
                        )}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {calibrations.map((cal) => {
                        const limiteAtual = getConfig().limiteCriterioMesaMmPorM ?? 0.030;
                        const cm = getCriterioMesaForDisplay({
                          calibration: cal,
                          instrumentType,
                          faixa: instrument.faixa,
                          limiteAtual,
                        });
                        return (
                          <TableRow key={cal.id}>
                            <TableCell>{format(parseISO(cal.dataCalibracao), 'dd/MM/yyyy', { locale: ptBR })}</TableCell>
                            <TableCell>{cal.dataVencimento ? format(parseISO(cal.dataVencimento), 'dd/MM/yyyy', { locale: ptBR }) : '-'}</TableCell>
                            <TableCell className="text-right font-mono text-sm">{cal.erro ?? '-'}</TableCell>
                            <TableCell className="text-right font-mono text-sm">{cal.incerteza ?? '-'}</TableCell>
                            <TableCell className="text-right font-mono text-sm">{cal.ema ?? '-'}</TableCell>
                            <TableCell>
                              {cal.resultado === 'conforme' ? (
                                <Badge className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400">Conforme</Badge>
                              ) : (
                                <Badge className="bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400">Não conforme</Badge>
                              )}
                            </TableCell>
                            {isMesaInspecao(instrumentType) && (
                              <>
                                <TableCell className="text-right font-mono text-sm">{cm ? `${cm.criterio.toFixed(4)} mm/m` : '—'}</TableCell>
                                <TableCell className="text-right font-mono text-sm">{cm ? cm.limite : '—'}</TableCell>
                                <TableCell>
                                  {!cm ? (
                                    <span className="text-muted-foreground">—</span>
                                  ) : cm.conforme ? (
                                    <Badge className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400">🟢 Conforme</Badge>
                                  ) : (
                                    <Badge className="bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400">🟡 Acima Limite</Badge>
                                  )}
                                </TableCell>
                              </>
                            )}
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history">
          <Card>
            <CardHeader>
              <CardTitle>Histórico de Trocas</CardTitle>
              <CardDescription>
                Todas as movimentações deste instrumento
              </CardDescription>
            </CardHeader>
            <CardContent>
              {exchanges.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <ArrowLeftRight className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <p>Nenhuma troca registrada</p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Data/Hora</TableHead>
                      <TableHead>Ação</TableHead>
                      <TableHead>Local</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Motivo</TableHead>
                      <TableHead>Operador</TableHead>
                      <TableHead>Usuário (Sistema)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {exchanges.map((exchange) => {
                      const isSaida = exchange.instrumentoSaiId === instrument.id;
                      const isEntrada = exchange.instrumentoEntraId === instrument.id;
                      
                      return (
                        <TableRow key={exchange.id}>
                          <TableCell className="font-mono text-sm">
                            {formatDate(exchange.dataHora)}
                          </TableCell>
                          <TableCell>
                            {isSaida && isEntrada ? (
                              <Badge variant="outline">Saiu e Entrou</Badge>
                            ) : isSaida ? (
                              <Badge variant="destructive">Saiu</Badge>
                            ) : (
                              <Badge variant="default">Entrou</Badge>
                            )}
                          </TableCell>
                          <TableCell>{exchange.localNome}</TableCell>
                          <TableCell>
                            {isSaida 
                              ? formatExitStatus(exchange.instrumentoSaiStatus)
                              : 'Em uso'
                            }
                          </TableCell>
                          <TableCell className="max-w-[200px] truncate">
                            {exchange.motivo}
                          </TableCell>
                          <TableCell>{exchange.operador}</TableCell>
                          <TableCell className="text-muted-foreground">{exchange.usuarioSistema}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Exchange Dialog */}
      <ExchangeDialog
        open={isExchangeDialogOpen}
        onOpenChange={setIsExchangeDialogOpen}
        onSuccess={loadData}
        preselectedInstrumentId={instrument.id}
      />
    </div>
  );
}
