import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Gauge, Upload, Plus, AlertCircle, CheckCircle2, AlertTriangle } from 'lucide-react';
import { validateBackup, restoreBackup } from '@/lib/storage';
import type { BackupData } from '@/types';

const STORAGE_KEY_INITIALIZED = 'app_sistema_inicializado';

export function isSystemInitialized(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY_INITIALIZED) === 'true';
  } catch {
    return false;
  }
}

export function markSystemInitialized(): void {
  localStorage.setItem(STORAGE_KEY_INITIALIZED, 'true');
}

export default function InitSetup() {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const [preview, setPreview] = useState<{ instrumentos: number; usuarios: number; calibracoes: number } | null>(null);
  const [backupData, setBackupData] = useState<BackupData | null>(null);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError('');
    setWarnings([]);
    setPreview(null);
    setBackupData(null);
    setIsLoading(true);

    try {
      const text = await file.text();
      const data = JSON.parse(text);
      
      const validation = validateBackup(data);
      
      if (!validation.valid) {
        setError(validation.message);
        setIsLoading(false);
        return;
      }

      if (validation.warnings) {
        setWarnings(validation.warnings);
      }

      setPreview(validation.preview || null);
      setBackupData(data as BackupData);
    } catch (err) {
      setError('Erro ao ler o arquivo. Verifique se é um arquivo JSON válido.');
    }
    
    setIsLoading(false);
  };

  const handleRestoreBackup = () => {
    if (!backupData) return;

    setIsLoading(true);
    
    try {
      restoreBackup(backupData, 'replace');
      markSystemInitialized();
      navigate('/login');
      window.location.reload();
    } catch (err) {
      setError('Erro ao restaurar backup.');
      setIsLoading(false);
    }
  };

  const handleStartEmpty = () => {
    markSystemInitialized();
    navigate('/login');
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="w-full max-w-lg">
        {/* Logo/Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-lg bg-primary mb-4">
            <Gauge className="w-8 h-8 text-primary-foreground" />
          </div>
          <h1 className="text-2xl font-bold text-foreground">Sistema de Instrumentos</h1>
          <p className="text-muted-foreground mt-1">Gestão de Metrologia Industrial</p>
        </div>

        <Card className="card-industrial">
          <CardHeader className="text-center">
            <CardTitle>Inicialização do Sistema</CardTitle>
            <CardDescription>
              O sistema está pronto para ser inicializado. Escolha uma opção abaixo:
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {error && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            {/* Upload Backup */}
            <div className="space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                onChange={handleFileSelect}
                className="hidden"
              />
              
              <Button
                variant="outline"
                className="w-full h-24 flex flex-col gap-2 border-dashed"
                onClick={() => fileInputRef.current?.click()}
                disabled={isLoading}
              >
                <Upload className="h-6 w-6" />
                <span>Carregar Backup Existente</span>
                <span className="text-xs text-muted-foreground">Arquivo .json</span>
              </Button>

              {/* Preview do backup */}
              {preview && (
                <div className="p-4 bg-muted rounded-md space-y-2">
                  <div className="flex items-center gap-2 text-success">
                    <CheckCircle2 className="h-4 w-4" />
                    <span className="font-medium">Backup válido encontrado</span>
                  </div>
                  <div className="text-sm text-muted-foreground space-y-1">
                    <p>• {preview.usuarios} usuário(s)</p>
                    <p>• {preview.instrumentos} instrumento(s)</p>
                    <p>• {(preview as { locais?: number }).locais || 0} local(is)</p>
                    <p>• {(preview as { trocas?: number }).trocas || 0} troca(s)</p>
                    <p>• {preview.calibracoes} calibração(ões)</p>
                  </div>
                  
                  {warnings.length > 0 && (
                    <Alert className="mt-3">
                      <AlertTriangle className="h-4 w-4" />
                      <AlertDescription>
                        {warnings.map((w, i) => (
                          <p key={i}>{w}</p>
                        ))}
                      </AlertDescription>
                    </Alert>
                  )}

                  <Button 
                    className="w-full mt-3" 
                    onClick={handleRestoreBackup}
                    disabled={isLoading}
                  >
                    {isLoading ? 'Restaurando...' : 'Restaurar Backup'}
                  </Button>
                </div>
              )}
            </div>

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-card px-2 text-muted-foreground">ou</span>
              </div>
            </div>

            {/* Start Empty */}
            <Button
              variant="secondary"
              className="w-full h-16 flex flex-col gap-1"
              onClick={handleStartEmpty}
              disabled={isLoading}
            >
              <div className="flex items-center gap-2">
                <Plus className="h-4 w-4" />
                <span>Iniciar Sistema Vazio</span>
              </div>
              <span className="text-xs text-muted-foreground">
                Você precisará criar o primeiro administrador
              </span>
            </Button>

            <p className="text-xs text-center text-muted-foreground">
              Os dados são armazenados localmente no seu navegador.
              <br />
              Recomenda-se fazer backups regularmente.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
