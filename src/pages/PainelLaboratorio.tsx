import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  getInstruments,
  getLocations,
  getCalibrations,
  getLastCalibration,
  getMaintenanceRecords,
  getLocationById,
  getInstrumentTypeById,
} from '@/lib/storage';
import { CheckCircle2, CircleDot, Wrench, AlertTriangle, MapPin, Calendar, Clock } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function PainelLaboratorio() {
  const data = useMemo(() => {
    const instruments = getInstruments().filter(i => !i.deletado && !i.oculto);
    const locations = getLocations().filter(l => l.ativo);
    const maintenanceRecords = getMaintenanceRecords().filter(m => m.statusManutencao === 'aberta');
    const now = new Date();

    // Status counts
    const counts = { disponivel: 0, em_uso: 0, calibracao: 0, manutencao: 0 };
    instruments.forEach(i => {
      if (i.status in counts) counts[i.status as keyof typeof counts]++;
    });

    // Instruments by location
    const byLocation = locations
      .map(loc => ({
        local: loc,
        instrumentos: instruments.filter(i => i.localAtualId === loc.id && i.status === 'em_uso'),
      }))
      .filter(g => g.instrumentos.length > 0)
      .sort((a, b) => a.local.nome.localeCompare(b.local.nome));

    // Calibrations expiring in 30 days
    const calibracoesProximas = instruments
      .filter(i => i.requerCalibracao)
      .map(i => {
        const last = getLastCalibration(i.id);
        if (!last) return null;
        const venc = new Date(last.dataVencimento || last.proximaCalibracao || '');
        if (isNaN(venc.getTime())) return null;
        const dias = Math.ceil((venc.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
        if (dias < 0 || dias > 30) return null;
        return { instrumento: i, vencimento: venc, dias };
      })
      .filter(Boolean)
      .sort((a, b) => a!.dias - b!.dias) as { instrumento: typeof instruments[0]; vencimento: Date; dias: number }[];

    return { counts, byLocation, calibracoesProximas, maintenanceRecords, instruments };
  }, []);

  const statusCards = [
    { label: 'Disponível', count: data.counts.disponivel, icon: CheckCircle2, color: 'text-green-600 bg-green-100 dark:bg-green-900/30' },
    { label: 'Em Uso', count: data.counts.em_uso, icon: CircleDot, color: 'text-purple-600 bg-purple-100 dark:bg-purple-900/30' },
    { label: 'Calibração', count: data.counts.calibracao, icon: Calendar, color: 'text-orange-600 bg-orange-100 dark:bg-orange-900/30' },
    { label: 'Manutenção', count: data.counts.manutencao, icon: Wrench, color: 'text-red-600 bg-red-100 dark:bg-red-900/30' },
  ];

  const getInstrumentRoute = (inst: { categoriaItem: string; id: string }) => {
    const prefix = inst.categoriaItem === 'balanca' ? '/balancas' : inst.categoriaItem === 'amperimetro' ? '/amperimetros' : inst.categoriaItem === 'maquina' ? '/afericoes-maquinas' : '/instrumentos';
    return `${prefix}/${inst.id}`;
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Painel do Laboratório</h1>

      {/* SEÇÃO 1 — Status Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {statusCards.map(s => (
          <Card key={s.label}>
            <CardContent className="pt-4 pb-4 flex items-center gap-3">
              <div className={`p-2.5 rounded-lg ${s.color}`}>
                <s.icon className="w-5 h-5" />
              </div>
              <div>
                <p className="text-2xl font-bold">{s.count}</p>
                <p className="text-xs text-muted-foreground">{s.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* SEÇÃO 2 — Instrumentos por Local */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <MapPin className="w-5 h-5" />
            Instrumentos por Local (em uso)
          </CardTitle>
        </CardHeader>
        <CardContent>
          {data.byLocation.length === 0 ? (
            <p className="text-muted-foreground text-sm">Nenhum instrumento em uso em locais ativos.</p>
          ) : (
            <div className="space-y-4">
              {data.byLocation.map(g => (
                <div key={g.local.id}>
                  <h3 className="font-semibold text-sm mb-1">{g.local.nome} <Badge variant="secondary" className="ml-1">{g.instrumentos.length}</Badge></h3>
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>TAG</TableHead>
                          <TableHead>Descrição</TableHead>
                          <TableHead>Tipo</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {g.instrumentos.map(i => (
                          <TableRow key={i.id}>
                            <TableCell>
                              <Link to={getInstrumentRoute(i)} className="text-primary hover:underline font-mono text-xs">{i.tag}</Link>
                            </TableCell>
                            <TableCell className="text-sm">{i.nome}</TableCell>
                            <TableCell className="text-sm text-muted-foreground">{getInstrumentTypeById(i.tipoInstrumentoId)?.nome || '-'}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* SEÇÃO 3 — Calibrações próximas (30 dias) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <AlertTriangle className="w-5 h-5 text-warning" />
            Calibrações vencendo em até 30 dias
          </CardTitle>
        </CardHeader>
        <CardContent>
          {data.calibracoesProximas.length === 0 ? (
            <p className="text-muted-foreground text-sm">Nenhuma calibração vence nos próximos 30 dias.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>TAG</TableHead>
                    <TableHead>Instrumento</TableHead>
                    <TableHead>Vencimento</TableHead>
                    <TableHead>Dias</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.calibracoesProximas.map(c => (
                    <TableRow key={c.instrumento.id}>
                      <TableCell>
                        <Link to={getInstrumentRoute(c.instrumento)} className="text-primary hover:underline font-mono text-xs">{c.instrumento.tag}</Link>
                      </TableCell>
                      <TableCell className="text-sm">{c.instrumento.nome}</TableCell>
                      <TableCell className="text-sm">{c.vencimento.toLocaleDateString('pt-BR')}</TableCell>
                      <TableCell>
                        <Badge variant={c.dias <= 7 ? 'destructive' : 'secondary'}>{c.dias} dias</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* SEÇÃO 4 — Manutenções abertas */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Clock className="w-5 h-5" />
            Manutenções Abertas
          </CardTitle>
        </CardHeader>
        <CardContent>
          {data.maintenanceRecords.length === 0 ? (
            <p className="text-muted-foreground text-sm">Nenhuma manutenção aberta no momento.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Instrumento</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead>Data Envio</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.maintenanceRecords.map(m => (
                    <TableRow key={m.id}>
                      <TableCell className="font-mono text-xs">{m.instrumentoCodigo}</TableCell>
                      <TableCell className="text-sm max-w-[200px] truncate">{m.descricao}</TableCell>
                      <TableCell className="text-sm">{m.dataEnvio ? new Date(m.dataEnvio).toLocaleDateString('pt-BR') : '-'}</TableCell>
                      <TableCell>
                        <Link to={`/manutencoes/${m.id}`} className="text-primary hover:underline text-xs">Detalhes</Link>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
