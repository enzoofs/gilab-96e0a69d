import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { AlertCircle, Gauge, Lock, User, Upload } from 'lucide-react';
import { createUser } from '@/lib/auth';
import UploadBackupDialog from '@/components/backup/UploadBackupDialog';

export default function Login() {
  const navigate = useNavigate();
  const { login, needsFirstUser, checkAuth } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [rememberUser, setRememberUser] = useState(false);
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  
  // Form states
  const [username, setUsername] = useState(() => localStorage.getItem('remembered_user') || '');
  const [password, setPassword] = useState('');
  
  // First user creation states
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    
    const result = await login(username, password);
    
    if (result.success) {
      if (rememberUser) {
        localStorage.setItem('remembered_user', username);
      } else {
        localStorage.removeItem('remembered_user');
      }
      navigate('/');
    } else {
      setError(result.message);
    }
    
    setIsLoading(false);
  };

  const handleCreateFirstUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    if (password !== confirmPassword) {
      setError('As senhas não coincidem');
      return;
    }
    
    setIsLoading(true);
    
    const result = await createUser(nome, username, password, 'admin', email);
    
    if (result.success) {
      checkAuth();
      const loginResult = await login(username, password);
      if (loginResult.success) {
        navigate('/');
      }
    } else {
      setError(result.message);
    }
    
    setIsLoading(false);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="w-full max-w-md">
        {/* Logo/Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-lg bg-primary mb-4">
            <Gauge className="w-8 h-8 text-primary-foreground" />
          </div>
          <h1 className="text-2xl font-bold text-foreground">Sistema de Instrumentos</h1>
          <p className="text-muted-foreground mt-1">Gestão de Metrologia Industrial</p>
        </div>

        <Card className="card-industrial">
          <CardHeader>
            <CardTitle>{needsFirstUser ? 'Criar Administrador' : 'Entrar no Sistema'}</CardTitle>
            <CardDescription>
              {needsFirstUser 
                ? 'Configure o primeiro usuário administrador'
                : 'Digite suas credenciais para acessar'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {error && (
              <div className="flex items-center gap-2 p-3 mb-4 text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-md">
                <AlertCircle className="w-4 h-4" />
                {error}
              </div>
            )}

            <form onSubmit={needsFirstUser ? handleCreateFirstUser : handleLogin} className="space-y-4">
              {needsFirstUser && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="nome">Nome Completo</Label>
                    <Input id="nome" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Seu nome completo" required />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="email">Email (opcional)</Label>
                    <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="seu@email.com" />
                  </div>
                </>
              )}

              <div className="space-y-2">
                <Label htmlFor="username">Usuário</Label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input id="username" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="nome.usuario" className="pl-10" required />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="user-pwd">Senha</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input 
                    id="user-pwd" 
                    name="user-pwd"
                    type="password" 
                    autoComplete="new-password"
                    data-lpignore="true"
                    data-form-type="other"
                    value={password} 
                    onChange={(e) => setPassword(e.target.value)} 
                    placeholder="••••••••" 
                    className="pl-10" 
                    required 
                  />
                </div>
              </div>

              {needsFirstUser && (
                <div className="space-y-2">
                  <Label htmlFor="confirm-pwd">Confirmar Senha</Label>
                  <Input 
                    id="confirm-pwd" 
                    name="confirm-pwd"
                    type="password" 
                    autoComplete="new-password"
                    data-lpignore="true"
                    data-form-type="other"
                    value={confirmPassword} 
                    onChange={(e) => setConfirmPassword(e.target.value)} 
                    placeholder="••••••••" 
                    required 
                  />
                </div>
              )}

              {!needsFirstUser && (
                <div className="flex items-center space-x-2">
                  <Checkbox id="remember" checked={rememberUser} onCheckedChange={(checked) => setRememberUser(!!checked)} />
                  <Label htmlFor="remember" className="text-sm font-normal cursor-pointer">Lembrar usuário</Label>
                </div>
              )}

              <Button type="submit" className="w-full btn-industrial" disabled={isLoading}>
                {isLoading ? 'Aguarde...' : needsFirstUser ? 'Criar Administrador' : 'Entrar'}
              </Button>

              {!needsFirstUser && (
                <div className="text-center text-sm">
                  <span className="text-muted-foreground">Não tem conta? </span>
                  <Link to="/registrar" className="text-primary hover:underline">
                    Criar conta
                  </Link>
                </div>
              )}

              {/* Upload Backup Button */}
              <div className="pt-4 border-t">
                <p className="text-xs text-muted-foreground text-center mb-2">
                  Possui um backup do sistema?
                </p>
                <Button 
                  type="button"
                  variant="outline" 
                  className="w-full" 
                  onClick={() => setUploadDialogOpen(true)}
                >
                  <Upload className="w-4 h-4 mr-2" />
                  Carregar Backup
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-muted-foreground mt-6">
          Sistema offline • Dados armazenados localmente
        </p>
      </div>

      {/* Upload Backup Dialog */}
      <UploadBackupDialog
        open={uploadDialogOpen}
        onOpenChange={setUploadDialogOpen}
        onSuccess={() => {
          checkAuth();
        }}
      />
    </div>
  );
}
