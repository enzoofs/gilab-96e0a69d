import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { downloadBackup } from '@/lib/storage';
import { useBackup } from '@/contexts/BackupContext';
import { AlertTriangle, Download, LogOut, X } from 'lucide-react';

interface LogoutConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirmLogout: () => void;
}

export default function LogoutConfirmDialog({ open, onOpenChange, onConfirmLogout }: LogoutConfirmDialogProps) {
  const { backupAtualizado, markUpdated } = useBackup();

  const handleDownloadBackup = () => {
    downloadBackup();
    markUpdated();
    onOpenChange(false);
  };

  const handleLogoutWithoutBackup = () => {
    onConfirmLogout();
    onOpenChange(false);
  };

  // Se o backup está atualizado, não mostra o dialog
  if (backupAtualizado) {
    // Executa logout direto
    if (open) {
      onConfirmLogout();
      onOpenChange(false);
    }
    return null;
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-w-md">
        <AlertDialogHeader>
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-full bg-warning/10">
              <AlertTriangle className="h-6 w-6 text-warning" />
            </div>
            <AlertDialogTitle>ATENÇÃO</AlertDialogTitle>
          </div>
          <AlertDialogDescription className="text-left pt-2">
            Nenhuma alteração será salva se o backup não for baixado.
            <br />
            <strong>Deseja baixar o arquivo agora?</strong>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex-col gap-2 sm:flex-col">
          <Button onClick={handleDownloadBackup} className="w-full gap-2">
            <Download className="h-4 w-4" />
            Baixar Backup
          </Button>
          <Button 
            variant="destructive" 
            onClick={handleLogoutWithoutBackup}
            className="w-full gap-2"
          >
            <LogOut className="h-4 w-4" />
            Sair sem baixar
          </Button>
          <AlertDialogCancel className="w-full gap-2 mt-0">
            <X className="h-4 w-4" />
            Cancelar
          </AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
