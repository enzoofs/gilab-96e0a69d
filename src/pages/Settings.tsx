import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { getConfig, updateConfig, addLogEvent } from '@/lib/storage';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Settings as SettingsIcon, Info, Save } from 'lucide-react';
import { toast } from 'sonner';

export default function SettingsPage() {
  const { user } = useAuth();
  const [config, setConfig] = useState(getConfig());
  const [limite, setLimite] = useState<string>(
    String(config.limiteCriterioMesaMmPorM ?? 0.030).replace('.', ',')
  );

  const isAdmin = user?.perfil === 'admin';

  const handleSaveCalibracao = () => {
    const parsed = parseFloat(limite.replace(',', '.'));
    if (isNaN(parsed) || parsed <= 0) {
      toast.error('Informe um valor numérico positivo para o limite');
      return;
    }
    const before = config.limiteCriterioMesaMmPorM ?? 0.030;
    updateConfig({ limiteCriterioMesaMmPorM: parsed });
    setConfig(getConfig());
    if (user) {
      addLogEvent({
        action: 'configuracao_alterada',
        module: 'sistema',
        details: `Limite Critério Mesa alterado: ${before} → ${parsed} mm/m`,
        severity: 'info',
        userName: user.nome,
        userId: user.id,
        userRole: user.perfil,
      });
    }
    toast.success('Configuração de calibração salva');
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-center gap-3">
        <SettingsIcon className="w-6 h-6 text-primary" />
        <div>
          <h1 className="text-2xl font-bold">Configurações</h1>
          <p className="text-muted-foreground text-sm">Parâmetros globais do sistema</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Calibração</CardTitle>
          <CardDescription>
            Parâmetros utilizados nos cálculos metrológicos complementares
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="limiteCriterioMesa">
              Limite Critério Mesa (mm/m)
            </Label>
            <Input
              id="limiteCriterioMesa"
              type="text"
              inputMode="decimal"
              value={limite}
              onChange={(e) => setLimite(e.target.value)}
              disabled={!isAdmin}
              className="font-mono max-w-[200px]"
              placeholder="0,030"
            />
            <p className="text-xs text-muted-foreground">
              Valor inicial padrão: <span className="font-mono">0,030 mm/m</span>.
              Usado apenas no <strong>Critério da Mesa</strong> (indicador interno
              exclusivo para instrumentos do tipo <em>Mesa de Inspeção</em>).
            </p>
          </div>

          <Alert>
            <Info className="h-4 w-4" />
            <AlertDescription className="text-xs">
              O Critério da Mesa é calculado por: <strong>(|Erro| + Incerteza) / Faixa</strong>.
              Este indicador é complementar e <strong>não substitui</strong> o resultado metrológico
              oficial (<span className="font-mono">|Erro| + Incerteza ≤ EMA</span>).
            </AlertDescription>
          </Alert>

          {isAdmin && (
            <Button onClick={handleSaveCalibracao}>
              <Save className="w-4 h-4 mr-2" />
              Salvar
            </Button>
          )}
          {!isAdmin && (
            <p className="text-xs text-muted-foreground italic">
              Somente administradores podem alterar este parâmetro.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
