import { useState } from 'react';
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { downloadBackup } from '@/lib/storage';
import { useBackup } from '@/contexts/BackupContext';
import { AlertTriangle, Download, LogOut } from 'lucide-react';

interface SessionExpiredDialogProps {
  open: boolean;
  onConfirmLogout: () => void;
}

export default function SessionExpiredDialog({ open, onConfirmLogout }: SessionExpiredDialogProps) {
  const { markUpdated } = useBackup();
  const [confirmExit, setConfirmExit] = useState(false);

  const handleDownloadAndLogout = () => {
    downloadBackup();
    markUpdated();
    onConfirmLogout();
  };

  const handleExitWithoutBackup = () => {
    if (!confirmExit) {
      setConfirmExit(true);
      return;
    }
    onConfirmLogout();
  };

  return (
    <AlertDialog open={open}>
      <AlertDialogContent className="max-w-md" onEscapeKeyDown={(e) => e.preventDefault()}>
        <AlertDialogHeader>
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-full bg-warning/10">
              <AlertTriangle className="h-6 w-6 text-warning" />
            </div>
            <AlertDialogTitle>⚠️ Sessão expirada por inatividade</AlertDialogTitle>
          </div>
          <AlertDialogDescription className="text-left pt-2">
            Para evitar perda de dados, é obrigatório realizar um backup antes de sair do sistema.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex-col gap-2 sm:flex-col">
          <Button onClick={handleDownloadAndLogout} className="w-full gap-2">
            <Download className="h-4 w-4" />
            Baixar Backup JSON
          </Button>
          {!confirmExit ? (
            <Button
              variant="outline"
              onClick={handleExitWithoutBackup}
              className="w-full gap-2"
            >
              <LogOut className="h-4 w-4" />
              Sair sem Backup
            </Button>
          ) : (
            <div className="space-y-2 w-full">
              <p className="text-sm text-destructive text-center font-medium">
                Tem certeza que deseja sair sem realizar backup? Alterações recentes podem ser perdidas.
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => setConfirmExit(false)}
                  className="flex-1"
                >
                  Cancelar
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => onConfirmLogout()}
                  className="flex-1 gap-2"
                >
                  <LogOut className="h-4 w-4" />
                  Confirmar saída
                </Button>
              </div>
            </div>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
