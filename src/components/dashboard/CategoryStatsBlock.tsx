import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Gauge, Package, Wrench, Calendar, Settings } from 'lucide-react';
import type { CategoryStats } from '@/lib/storage';

interface CategoryStatsBlockProps {
  title: string;
  stats: CategoryStats;
  accentClass: string;
}

const items = [
  { key: 'total' as const, label: 'Total', icon: Gauge, colorClass: 'text-muted-foreground' },
  { key: 'disponiveis' as const, label: 'Disponíveis', icon: Package, colorClass: 'text-success' },
  { key: 'emUso' as const, label: 'Em Uso', icon: Wrench, colorClass: 'text-info' },
  { key: 'emCalibracao' as const, label: 'Em Calibração', icon: Calendar, colorClass: 'text-warning' },
  { key: 'emManutencao' as const, label: 'Em Manutenção', icon: Settings, colorClass: 'text-orange-500' },
];

export default function CategoryStatsBlock({ title, stats, accentClass }: CategoryStatsBlockProps) {
  return (
    <div className="space-y-3">
      <h2 className={`text-base font-semibold flex items-center gap-2 ${accentClass}`}>
        <span className={`w-3 h-3 rounded-full ${accentClass.replace('text-', 'bg-')}`} />
        {title}
      </h2>
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
        {items.map(({ key, label, icon: Icon, colorClass }) => (
          <Card key={key} className="card-industrial">
            <CardHeader className="flex flex-row items-center justify-between pb-2 p-4">
              <CardTitle className="text-xs font-medium text-muted-foreground">{label}</CardTitle>
              <Icon className={`h-4 w-4 ${colorClass}`} />
            </CardHeader>
            <CardContent className="p-4 pt-0">
              <div className={`text-2xl font-bold font-mono ${key !== 'total' ? colorClass : ''}`}>
                {stats[key]}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
