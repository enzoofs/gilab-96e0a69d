import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Settings as SettingsIcon, Info, Ruler } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useNavigate } from 'react-router-dom';

export default function SettingsPage() {
  useAuth();
  const navigate = useNavigate();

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
            Os parâmetros metrológicos são configurados no cadastro de cada Tipo de Instrumento
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Alert>
            <Info className="h-4 w-4" />
            <AlertDescription className="text-xs space-y-2">
              <p>
                O <strong>Critério da Mesa (mm/m)</strong> agora pertence ao cadastro do
                Tipo de Instrumento — junto com EMA, faixa, resolução e periodicidade.
              </p>
              <p>
                Apenas tipos correspondentes a <em>Mesa de Inspeção</em> utilizam este parâmetro.
                Demais tipos ignoram o campo.
              </p>
              <p className="italic">
                Cálculo: <span className="font-mono">(|Erro| + Incerteza) / Faixa ≤ Critério da Mesa</span>.
                Este indicador é complementar e <strong>não substitui</strong> o resultado metrológico oficial
                (<span className="font-mono">|Erro| + Incerteza ≤ EMA</span>).
              </p>
            </AlertDescription>
          </Alert>

          <Button variant="outline" onClick={() => navigate('/tipos-instrumento')}>
            <Ruler className="w-4 h-4 mr-2" />
            Abrir Tipos de Instrumento
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
