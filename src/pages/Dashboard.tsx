import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { getDaysSinceLastBackup, downloadBackup, getExchanges, getStatsByCategory, getInstruments, getInstrumentTypeById, getLastCalibration, getConfig } from '@/lib/storage';
import { isMesaInspecao, getCriterioMesaForDisplay } from '@/lib/calibration';
import { useBackup } from '@/contexts/BackupContext';
import { HardDrive, Plus, Calendar, ArrowRight, ArrowLeftRight, Ruler } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useMemo } from 'react';
import CategoryStatsBlock from '@/components/dashboard/CategoryStatsBlock';

export default function Dashboard() {
  const { user } = useAuth();
  const { markUpdated } = useBackup();
  const navigate = useNavigate();
  const daysSinceBackup = getDaysSinceLastBackup();

  const statsByCategory = useMemo(() => getStatsByCategory(), []);

  const mesasForaCriterio = useMemo(() => {
    const limiteAtual = getConfig().limiteCriterioMesaMmPorM ?? 0.030;
    return getInstruments().filter(inst => {
      if (inst.oculto || inst.deletado || inst.status === 'inativo' || inst.status === 'descartado') return false;
      const tipo = inst.tipoInstrumentoId ? getInstrumentTypeById(inst.tipoInstrumentoId) : null;
      if (!isMesaInspecao(tipo)) return false;
      const last = getLastCalibration(inst.id);
      if (!last) return false;
      const cm = getCriterioMesaForDisplay({ calibration: last, instrumentType: tipo, faixa: inst.faixa, limiteAtual });
      return !!cm && !cm.conforme;
    }).length;
  }, []);

  const lastExchanges = useMemo(() => {
    const exchanges = getExchanges();
    return exchanges
      .sort((a, b) => new Date(b.dataHora).getTime() - new Date(a.dataHora).getTime())
      .slice(0, 5);
  }, []);

  const getBackupStatus = () => {
    if (daysSinceBackup === null) return { color: 'bg-destructive', text: 'Nunca realizado', urgent: true };
    if (daysSinceBackup <= 7) return { color: 'bg-success', text: `Há ${daysSinceBackup} dias`, urgent: false };
    if (daysSinceBackup <= 14) return { color: 'bg-warning', text: `Há ${daysSinceBackup} dias`, urgent: false };
    return { color: 'bg-destructive', text: `Há ${daysSinceBackup} dias`, urgent: true };
  };

  const backupStatus = getBackupStatus();

  const handleDownloadBackup = () => {
    downloadBackup();
    markUpdated();
  };

  const formatDateTime = (dateStr: string) => {
    return new Date(dateStr).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const canPerformActions = user?.perfil === 'admin' || user?.perfil === 'operador';

  const categoryBlocks = [
    { key: 'instrumento', title: 'Instrumentos', accent: 'text-blue-600 dark:text-blue-400' },
    { key: 'balanca', title: 'Balanças', accent: 'text-emerald-600 dark:text-emerald-400' },
    { key: 'amperimetro', title: 'Amperímetros', accent: 'text-purple-600 dark:text-purple-400' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-muted-foreground">Bem-vindo, {user?.nome}</p>
      </div>

      {/* Stats by Category */}
      {categoryBlocks.map(({ key, title, accent }) => {
        const stats = statsByCategory[key];
        if (!stats || stats.total === 0) return null;
        return (
          <CategoryStatsBlock
            key={key}
            title={title}
            stats={stats}
            accentClass={accent}
          />
        );
      })}

      {/* Show all blocks even if empty, but collapsed */}
      {categoryBlocks.every(({ key }) => !statsByCategory[key] || statsByCategory[key].total === 0) && (
        <p className="text-muted-foreground text-center py-4">Nenhum item cadastrado ainda.</p>
      )}

      {/* Backup */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className={`card-industrial border-l-4 ${backupStatus.urgent ? 'border-l-destructive' : 'border-l-success'}`}>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <HardDrive className="h-4 w-4" />
              Status do Backup
            </CardTitle>
            <span className={`indicator-dot ${backupStatus.color}`} />
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">Último backup: <span className="font-medium text-foreground">{backupStatus.text}</span></p>
            <Button onClick={handleDownloadBackup} variant={backupStatus.urgent ? "destructive" : "outline"} className="w-full">
              <HardDrive className="mr-2 h-4 w-4" />
              Fazer Backup Agora
            </Button>
          </CardContent>
        </Card>

        <Card
          className={`card-industrial border-l-4 ${mesasForaCriterio > 0 ? 'border-l-warning cursor-pointer' : 'border-l-muted'}`}
          onClick={() => mesasForaCriterio > 0 && navigate('/instrumentos?criterioMesa=acima')}
        >
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Ruler className="h-4 w-4" />
              📏 Mesas Fora do Critério
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <p className="text-2xl font-bold">{mesasForaCriterio}</p>
            <p className="text-xs text-muted-foreground">
              {mesasForaCriterio === 0
                ? 'Todas as mesas dentro do limite interno'
                : 'Clique para ver lista filtrada'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Last Exchanges */}
      <Card className="card-industrial">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-lg flex items-center gap-2">
            <ArrowLeftRight className="h-5 w-5" />
            Últimas Trocas
          </CardTitle>
          {canPerformActions && (
            <Button variant="outline" size="sm" onClick={() => navigate('/trocas')}>
              Ver Histórico <ArrowRight className="ml-2 h-3 w-3" />
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {lastExchanges.length === 0 ? (
            <p className="text-muted-foreground text-center py-4">Nenhuma troca registrada ainda.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data/Hora</TableHead>
                  <TableHead>Local</TableHead>
                  <TableHead>Saiu</TableHead>
                  <TableHead>Entrou</TableHead>
                  <TableHead>Operador</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lastExchanges.map((exchange) => (
                  <TableRow key={exchange.id}>
                    <TableCell className="font-mono text-sm">
                      {formatDateTime(exchange.dataHora)}
                    </TableCell>
                    <TableCell>{exchange.localNome}</TableCell>
                    <TableCell className="font-mono">
                      {exchange.instrumentoSaiCodigo || '-'}
                    </TableCell>
                    <TableCell className="font-mono">
                      {exchange.instrumentoEntraCodigo || '-'}
                    </TableCell>
                    <TableCell>{exchange.operador}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Quick Actions */}
      {canPerformActions && (
        <Card className="card-industrial">
          <CardHeader>
            <CardTitle className="text-lg">Ações Rápidas</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Button onClick={() => navigate('/instrumentos/novo')}>
              <Plus className="mr-2 h-4 w-4" />
              Novo Instrumento
            </Button>
            <Button variant="outline" onClick={() => navigate('/trocas')}>
              <ArrowLeftRight className="mr-2 h-4 w-4" />
              Efetuar Troca
            </Button>
            <Button variant="outline" onClick={() => navigate('/calibracoes')}>
              <Calendar className="mr-2 h-4 w-4" />
              Registrar Calibração
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}