import { useState, useRef } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { validateBackup, restoreBackup } from '@/lib/storage';
import { markBackupUpdated } from '@/lib/backupStatus';
import { toast } from 'sonner';
import { Upload, FileJson, AlertCircle, CheckCircle2, Package, Users, MapPin, ArrowLeftRight, FileText, Ruler } from 'lucide-react';
import type { BackupData } from '@/types';

interface UploadBackupDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

export default function UploadBackupDialog({
  open,
  onOpenChange,
  onSuccess,
}: UploadBackupDialogProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [backupData, setBackupData] = useState<BackupData | null>(null);
  const [validationResult, setValidationResult] = useState<{
    valido: boolean;
    mensagens: string[];
    avisos?: string[];
  } | null>(null);

  const resetState = () => {
    setBackupData(null);
    setValidationResult(null);
    setIsLoading(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleClose = () => {
    resetState();
    onOpenChange(false);
  };

  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsLoading(true);
    setValidationResult(null);
    setBackupData(null);

    try {
      const text = await file.text();
      const data = JSON.parse(text);
      
      const result = validateBackup(data);
      
      // Convert API response to local format
      setValidationResult({
        valido: result.valid,
        mensagens: result.valid ? [] : [result.message],
        avisos: result.warnings,
      });
      
      if (result.valid) {
        setBackupData(data as BackupData);
      }
    } catch (error) {
      setValidationResult({
        valido: false,
        mensagens: ['Arquivo JSON inválido ou corrompido'],
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleRestore = () => {
    if (!backupData) return;

    setIsLoading(true);
    
    try {
      // Restaurar backup com todos os dados
      restoreBackup(backupData, 'replace');
      markBackupUpdated();
      
      // Mostrar mensagem de sucesso antes do reload
      toast.success('Backup carregado com sucesso. O sistema foi restaurado.', {
        duration: 3000,
      });
      
      // Aguardar um momento para o toast aparecer, depois forçar reload completo
      // O reload é OBRIGATÓRIO para reidratar todos os estados React
      setTimeout(() => {
        window.location.reload();
      }, 500);
      
    } catch (error) {
      console.error('Erro ao restaurar backup:', error);
      toast.error('Erro ao restaurar backup. Nenhum dado foi aplicado.');
      setIsLoading(false);
    }
  };

  const getStats = (data: BackupData) => {
    return [
      { icon: Users, label: 'Usuários', count: data.usuarios?.length || 0 },
      { icon: Package, label: 'Instrumentos', count: data.instrumentos?.length || 0 },
      { icon: Ruler, label: 'Tipos', count: data.tiposInstrumento?.length || 0 },
      { icon: MapPin, label: 'Locais', count: data.locais?.length || 0 },
      { icon: ArrowLeftRight, label: 'Trocas', count: data.trocas?.length || 0 },
      { icon: FileText, label: 'Calibrações', count: data.calibracoes?.length || 0 },
    ];
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Upload className="w-5 h-5" />
            Carregar Backup
          </DialogTitle>
          <DialogDescription>
            Restaure os dados do sistema a partir de um arquivo de backup JSON
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* File Input */}
          <div 
            className="border-2 border-dashed rounded-lg p-6 text-center cursor-pointer hover:bg-muted/50 transition-colors"
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={handleFileSelect}
              className="hidden"
            />
            <FileJson className="w-10 h-10 mx-auto mb-2 text-muted-foreground" />
            <p className="text-sm font-medium">Clique para selecionar um arquivo</p>
            <p className="text-xs text-muted-foreground mt-1">Apenas arquivos .json</p>
          </div>

          {/* Loading */}
          {isLoading && (
            <p className="text-center text-sm text-muted-foreground">Processando...</p>
          )}

          {/* Validation Errors */}
          {validationResult && !validationResult.valido && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                <ul className="list-disc list-inside">
                  {validationResult.mensagens.map((msg, i) => (
                    <li key={i}>{msg}</li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}

          {/* Validation Warnings */}
          {validationResult?.avisos && validationResult.avisos.length > 0 && (
            <Alert>
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                <ul className="list-disc list-inside text-sm">
                  {validationResult.avisos.map((msg, i) => (
                    <li key={i}>{msg}</li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}

          {/* Backup Preview */}
          {backupData && validationResult?.valido && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-success">
                <CheckCircle2 className="w-4 h-4" />
                <span className="text-sm font-medium">Arquivo válido</span>
              </div>
              
              <div className="bg-muted rounded-lg p-3 space-y-2">
                <p className="text-xs text-muted-foreground">
                  Data do backup: {backupData.data_backup ? new Date(backupData.data_backup).toLocaleString('pt-BR') : 'N/A'}
                </p>
                <p className="text-xs text-muted-foreground">
                  Versão: {backupData.versao_sistema || 'N/A'}
                </p>
                
                <div className="grid grid-cols-2 gap-2 mt-3">
                  {getStats(backupData).map(stat => (
                    <div key={stat.label} className="flex items-center gap-2 text-sm">
                      <stat.icon className="w-4 h-4 text-muted-foreground" />
                      <span>{stat.label}:</span>
                      <span className="font-medium">{stat.count}</span>
                    </div>
                  ))}
                </div>
              </div>

              <Alert>
                <AlertCircle className="h-4 w-4" />
                <AlertDescription className="text-sm">
                  <strong>Atenção:</strong> Todos os dados atuais serão substituídos pelos dados do backup.
                </AlertDescription>
              </Alert>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleClose} disabled={isLoading}>
            Cancelar
          </Button>
          <Button 
            onClick={handleRestore} 
            disabled={!backupData || isLoading}
          >
            {isLoading ? 'Restaurando...' : 'Restaurar Backup'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}