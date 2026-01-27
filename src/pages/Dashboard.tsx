import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { getInstrumentStats, getDaysSinceLastBackup, downloadBackup, getExchanges, getLocationById } from '@/lib/storage';
import { useBackup } from '@/contexts/BackupContext';
import { Gauge, Package, Wrench, AlertTriangle, HardDrive, Plus, Calendar, ArrowRight, ArrowLeftRight, Settings } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useMemo } from 'react';

export default function Dashboard() {
  const { user } = useAuth();
  const { markUpdated } = useBackup();
  const navigate = useNavigate();
  const stats = getInstrumentStats();
  const daysSinceBackup = getDaysSinceLastBackup();

  // Get last 5 exchanges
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-muted-foreground">Bem-vindo, {user?.nome}</p>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
        <Card className="card-industrial">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total de Instrumentos</CardTitle>
            <Gauge className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold font-mono">{stats.total}</div>
          </CardContent>
        </Card>

        <Card className="card-industrial">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Disponíveis</CardTitle>
            <Package className="h-4 w-4 text-success" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold font-mono text-success">{stats.disponiveis}</div>
          </CardContent>
        </Card>

        <Card className="card-industrial">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Em Uso</CardTitle>
            <Wrench className="h-4 w-4 text-info" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold font-mono text-info">{stats.emUso}</div>
          </CardContent>
        </Card>

        <Card className="card-industrial">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Em Calibração</CardTitle>
            <Calendar className="h-4 w-4 text-warning" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold font-mono text-warning">{stats.emCalibracao || 0}</div>
          </CardContent>
        </Card>

        <Card className="card-industrial">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Em Manutenção</CardTitle>
            <Settings className="h-4 w-4 text-orange-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold font-mono text-orange-500">{stats.emManutencao || 0}</div>
          </CardContent>
        </Card>
      </div>

      {/* Backup Card & Alerts */}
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

        {(stats.calibracoesVencidas > 0 || stats.calibracoesProximas > 0) && (
          <Card className="card-industrial border-l-4 border-l-warning">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-warning" />
                Alertas de Calibração
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {stats.calibracoesVencidas > 0 && (
                <p className="text-sm text-destructive font-medium">
                  ⚠️ {stats.calibracoesVencidas} instrumento(s) com calibração vencida
                </p>
              )}
              {stats.calibracoesProximas > 0 && (
                <p className="text-sm text-warning">
                  🔔 {stats.calibracoesProximas} instrumento(s) vencem em 30 dias
                </p>
              )}
              <Button variant="outline" size="sm" className="mt-2" onClick={() => navigate('/calibracoes')}>
                Ver Detalhes <ArrowRight className="ml-2 h-3 w-3" />
              </Button>
            </CardContent>
          </Card>
        )}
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