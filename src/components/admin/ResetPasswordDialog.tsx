import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { resetPassword } from '@/lib/auth';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { Copy, Check } from 'lucide-react';

interface ResetPasswordDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetUser: { id: string; usuario: string; nome: string } | null;
  onSuccess: () => void;
}

export default function ResetPasswordDialog({
  open,
  onOpenChange,
  targetUser,
  onSuccess,
}: ResetPasswordDialogProps) {
  const { user: currentUser } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [tempPassword, setTempPassword] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleReset = async () => {
    if (!currentUser || !targetUser) return;

    setIsLoading(true);
    try {
      const result = await resetPassword(currentUser.id, currentUser.nome, targetUser.id);

      if (result.success && result.tempPassword) {
        setTempPassword(result.tempPassword);
        toast.success('Senha resetada com sucesso');
        onSuccess();
      } else {
        toast.error(result.message);
      }
    } catch (error) {
      toast.error('Erro ao resetar senha');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopy = async () => {
    if (tempPassword) {
      await navigator.clipboard.writeText(tempPassword);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast.success('Senha copiada para a área de transferência');
    }
  };

  const handleClose = () => {
    setTempPassword(null);
    setCopied(false);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Resetar Senha</DialogTitle>
          <DialogDescription>
            {tempPassword 
              ? 'Senha temporária gerada. O usuário deverá trocá-la no próximo login.'
              : `Resetar senha do usuário ${targetUser?.nome}?`
            }
          </DialogDescription>
        </DialogHeader>

        {tempPassword ? (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Senha Temporária</Label>
              <div className="flex gap-2">
                <Input
                  readOnly
                  value={tempPassword}
                  className="font-mono"
                />
                <Button
                  variant="outline"
                  size="icon"
                  onClick={handleCopy}
                >
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Copie esta senha e envie ao usuário. Ela será exigida na troca.
              </p>
            </div>

            <DialogFooter>
              <Button onClick={handleClose}>Fechar</Button>
            </DialogFooter>
          </div>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              Uma senha temporária será gerada. O usuário será obrigado a trocar a senha no próximo login.
            </p>

            <DialogFooter>
              <Button variant="outline" onClick={handleClose} disabled={isLoading}>
                Cancelar
              </Button>
              <Button onClick={handleReset} disabled={isLoading}>
                {isLoading ? 'Processando...' : 'Resetar Senha'}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
