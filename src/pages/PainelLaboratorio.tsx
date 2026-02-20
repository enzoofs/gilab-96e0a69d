import { useMemo } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import {
  getInstruments,
  getMaintenanceRecords,
} from '@/lib/storage';
import { getCalibrationStatus } from '@/lib/calibration';
import { CheckCircle2, CircleDot, Wrench, Calendar, AlertTriangle, Clock } from 'lucide-react';

export default function PainelLaboratorio() {
  const data = useMemo(() => {
    const instruments = getInstruments().filter(i => !i.deletado && !i.oculto);
    const maintenanceOpen = getMaintenanceRecords().filter(m => m.statusManutencao === 'aberta').length;

    const counts = { disponivel: 0, em_uso: 0, calibracao: 0, manutencao: 0 };
    let vencidas = 0;
    let vencemBreve = 0;

    instruments.forEach(i => {
      if (i.status in counts) counts[i.status as keyof typeof counts]++;
      if (i.requerCalibracao) {
        const cs = getCalibrationStatus(i.id);
        if (cs === 'vencida') vencidas++;
        else if (cs === 'vence_em_breve') vencemBreve++;
      }
    });

    return { counts, vencidas, vencemBreve, maintenanceOpen };
  }, []);

  const statusCards = [
    { label: 'Disponíveis', count: data.counts.disponivel, icon: CheckCircle2, color: 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/15' },
    { label: 'Em Uso', count: data.counts.em_uso, icon: CircleDot, color: 'text-violet-700 dark:text-violet-300 bg-violet-500/30' },
    { label: 'Em Calibração', count: data.counts.calibracao, icon: Calendar, color: 'text-amber-700 dark:text-amber-400 bg-amber-500/15' },
    { label: 'Em Manutenção', count: data.counts.manutencao, icon: Wrench, color: 'text-orange-700 dark:text-orange-400 bg-orange-500/15' },
  ];

  const alertCards = [
    { label: 'Calibrações vencidas', count: data.vencidas, icon: AlertTriangle, color: 'text-red-700 dark:text-red-400 bg-red-500/15' },
    { label: 'Vencem em até 30 dias', count: data.vencemBreve, icon: Clock, color: 'text-yellow-700 dark:text-yellow-400 bg-yellow-500/15' },
    { label: 'Manutenções abertas', count: data.maintenanceOpen, icon: Wrench, color: 'text-orange-700 dark:text-orange-400 bg-orange-500/15' },
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Painel do Laboratório</h1>

      <h2 className="text-lg font-semibold text-muted-foreground">Status dos Instrumentos</h2>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {statusCards.map(s => (
          <Card key={s.label}>
            <CardContent className="pt-5 pb-5 flex items-center gap-4">
              <div className={`p-3 rounded-lg ${s.color}`}>
                <s.icon className="w-6 h-6" />
              </div>
              <div>
                <p className="text-3xl font-bold">{s.count}</p>
                <p className="text-xs text-muted-foreground">{s.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <h2 className="text-lg font-semibold text-muted-foreground">Alertas</h2>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {alertCards.map(s => (
          <Card key={s.label}>
            <CardContent className="pt-5 pb-5 flex items-center gap-4">
              <div className={`p-3 rounded-lg ${s.color}`}>
                <s.icon className="w-6 h-6" />
              </div>
              <div>
                <p className="text-3xl font-bold">{s.count}</p>
                <p className="text-xs text-muted-foreground">{s.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
