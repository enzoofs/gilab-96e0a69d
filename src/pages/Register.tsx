import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AlertCircle, Gauge, Lock, User, Mail, UserPlus } from 'lucide-react';
import { createUser } from '@/lib/auth';
import { markBackupOutdated } from '@/lib/backupStatus';
import { addLog, generateId } from '@/lib/storage';

export default function Register() {
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  
  // Form states
  const [nome, setNome] = useState('');
  const [usuario, setUsuario] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmaSenha, setConfirmaSenha] = useState('');

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    if (senha !== confirmaSenha) {
      setError('As senhas não coincidem');
      return;
    }
    
    setIsLoading(true);
    
    // Criar usuário com perfil 'espectador' (auto-cadastro)
    const result = await createUser(nome, usuario, senha, 'espectador', email);
    
    if (result.success) {
      // Log de criação pelo próprio usuário
      addLog(
        'usuario_criado',
        `Usuário ${usuario} se registrou no sistema (perfil: espectador)`,
        nome,
        result.user?.id || generateId()
      );
      
      // Marcar backup como desatualizado
      markBackupOutdated();
      
      setSuccess(true);
    } else {
      setError(result.message);
    }
    
    setIsLoading(false);
  };

  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <div className="w-full max-w-md">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-lg bg-primary mb-4">
              <Gauge className="w-8 h-8 text-primary-foreground" />
            </div>
          </div>

          <Card className="card-industrial">
            <CardHeader className="text-center">
          <CardTitle className="text-success">Conta Criada com Sucesso!</CardTitle>
              <CardDescription>
                Você foi registrado com perfil de <strong>espectador</strong>.
                <br />
                Para obter mais permissões, solicite ao administrador.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild className="w-full">
                <Link to="/login">Ir para Login</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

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
            <CardTitle className="flex items-center gap-2">
              <UserPlus className="w-5 h-5" />
              Criar Conta
            </CardTitle>
            <CardDescription>
              Registre-se para acessar o sistema como espectador
            </CardDescription>
          </CardHeader>
          <CardContent>
            {error && (
              <div className="flex items-center gap-2 p-3 mb-4 text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-md">
                <AlertCircle className="w-4 h-4" />
                {error}
              </div>
            )}

            <form onSubmit={handleRegister} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="nome">Nome Completo *</Label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input 
                    id="nome" 
                    value={nome} 
                    onChange={(e) => setNome(e.target.value)} 
                    placeholder="Seu nome completo" 
                    className="pl-10"
                    required 
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="usuario">Nome de Usuário *</Label>
                <Input 
                  id="usuario" 
                  value={usuario} 
                  onChange={(e) => setUsuario(e.target.value)} 
                  placeholder="nome.usuario" 
                  required 
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="email">Email (opcional)</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input 
                    id="email" 
                    type="email" 
                    value={email} 
                    onChange={(e) => setEmail(e.target.value)} 
                    placeholder="seu@email.com"
                    className="pl-10"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="user-pwd">Senha *</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input 
                    id="user-pwd" 
                    name="user-pwd"
                    type="password" 
                    autoComplete="new-password"
                    data-lpignore="true"
                    data-form-type="other"
                    value={senha} 
                    onChange={(e) => setSenha(e.target.value)} 
                    placeholder="••••••••" 
                    className="pl-10"
                    required 
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Mínimo 8 caracteres, com maiúscula, minúscula e número
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirm-pwd">Confirmar Senha *</Label>
                <Input 
                  id="confirm-pwd" 
                  name="confirm-pwd"
                  type="password" 
                  autoComplete="new-password"
                  data-lpignore="true"
                  data-form-type="other"
                  value={confirmaSenha} 
                  onChange={(e) => setConfirmaSenha(e.target.value)} 
                  placeholder="••••••••" 
                  required 
                />
              </div>

              <Button type="submit" className="w-full btn-industrial" disabled={isLoading}>
                {isLoading ? 'Criando conta...' : 'Criar Conta'}
              </Button>
            </form>

            <div className="mt-4 text-center text-sm">
              <span className="text-muted-foreground">Já tem uma conta? </span>
              <Link to="/login" className="text-primary hover:underline">
                Fazer login
              </Link>
            </div>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-muted-foreground mt-6">
          Sistema offline • Dados armazenados localmente
        </p>
      </div>
    </div>
  );
}
