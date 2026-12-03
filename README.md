# Remix of Local Guard

tenho um super comando: Sistema Completo de Gestão de Instrumentos de Medição - VERSÃO FINAL
REQUISITO CRÍTICO DE SEGURANÇA: Este sistema NÃO PODE usar Supabase, Firebase ou qualquer serviço cloud. Todos os dados devem ser armazenados APENAS no localStorage do navegador com sistema robusto de backup em arquivo JSON. Este é um sistema para ambiente industrial com informações sensíveis.

🔒 SEGURANÇA E ARMAZENAMENTO - PRIORIDADE MÁXIMA
Sistema de Armazenamento Local

Usar EXCLUSIVAMENTE localStorage para todos os dados
Estrutura organizada:

javascript  localStorage.setItem('app_usuarios', JSON.stringify([...]));
  localStorage.setItem('app_instrumentos', JSON.stringify([...]));
  localStorage.setItem('app_calibracoes', JSON.stringify([...]));
  localStorage.setItem('app_movimentacoes', JSON.stringify([...]));
  localStorage.setItem('app_manutencoes', JSON.stringify([...]));
  localStorage.setItem('app_logs', JSON.stringify([...]));
  localStorage.setItem('app_config', JSON.stringify({...}));
Sistema de Backup em JSON - ESSENCIAL
Backup Manual

Botão "Fazer Backup" grande e destacado na página de Configurações e no Dashboard
Ao clicar, gerar arquivo JSON com TODOS os dados do sistema:

json  {
    "versao_sistema": "1.0.0",
    "data_backup": "2026-01-15T14:30:45.123Z",
    "usuarios": [...],
    "instrumentos": [...],
    "calibracoes": [...],
    "movimentacoes": [...],
    "manutencoes": [...],
    "logs": [...],
    "configuracoes": {...}
  }
```
- Nome do arquivo: `backup-instrumentos-2026-01-15-143045.json`
- **Download automático** para a pasta de Downloads do usuário
- Mensagem de sucesso: "✅ Backup realizado com sucesso! Arquivo salvo em Downloads"

#### Backup Automático Programado
- Checkbox nas Configurações: "Ativar backup automático"
- Dropdown: "Frequência" (3, 7, 15, 30 dias)
- Quando chegar a data, mostrar **notificação persistente** no topo da tela:
```
  ⚠️ Backup recomendado! Último backup há 7 dias.
  [Fazer Backup Agora] [Lembrar depois]
```
- Se usuário não fizer backup há mais de 15 dias, notificação fica **vermelha e fixa**

#### Restauração de Backup
- **Botão "Restaurar Backup"** na página de Configurações
- Input para upload de arquivo JSON
- Validar estrutura do arquivo antes de aplicar:
  - Verificar se tem todos os campos necessários
  - Verificar versão do sistema
  - Mostrar preview: "Este backup contém X instrumentos, Y usuários, Z calibrações"
- **Confirmação dupla com avisos**:
```
  ⚠️ ATENÇÃO!
  Esta ação irá:
  - Substituir TODOS os dados atuais
  - Não pode ser desfeita
  
  Deseja continuar?
  [Não] [Sim, fazer backup atual primeiro] [Sim, substituir]
```
- Opções de restauração:
  - **Substituir completamente**: apaga tudo e coloca os dados do backup
  - **Mesclar dados**: mantém dados atuais e adiciona do backup (instrumentos com mesmo ID são atualizados)

#### Avisos de Backup
Adicionar **card permanente** no Dashboard:
```
💾 STATUS DO BACKUP
Último backup: há 3 dias
Próximo recomendado: em 4 dias
[Fazer Backup Agora]
```

Cores do card:
- Verde: backup recente (< 7 dias)
- Amarelo: backup antigo (7-14 dias)
- Vermelho: backup crítico (> 14 dias)

#### Aviso na Primeira Execução
Modal que aparece no primeiro acesso ao sistema:
```
⚠️ IMPORTANTE - SEGURANÇA DOS SEUS DADOS

Este sistema armazena dados APENAS no seu navegador.

ATENÇÃO:
✓ Limpar cache do navegador APAGA todos os dados
✓ Desinstalar o navegador APAGA todos os dados
✓ Formatar o computador APAGA todos os dados

PROTEÇÃO:
✓ Faça backups regulares (recomendado: semanalmente)
✓ Guarde os arquivos .json em local seguro
✓ Considere múltiplas cópias de segurança

[Entendi, não mostrar novamente] [Fazer Backup Agora]
```

---

## 🔐 SISTEMA DE AUTENTICAÇÃO E USUÁRIOS

### Tela de Login
- **Primeira página** ao acessar o sistema
- Campos: Usuário e Senha
- Checkbox "Lembrar usuário" (salva apenas o nome, nunca a senha)
- Link "Esqueci minha senha" → redireciona para admin resetar
- Validação de credenciais contra localStorage
- Mensagens de erro claras: "Usuário ou senha incorretos"

### Primeiro Acesso - Criar Admin
Se `localStorage.getItem('app_usuarios')` estiver vazio:
- Mostrar tela especial: "Bem-vindo! Crie o primeiro administrador"
- Campos:
  - Nome completo
  - Nome de usuário (sem espaços)
  - Email (opcional)
  - Senha (mínimo 8 caracteres)
  - Confirmar senha
- Criar usuário com perfil "Administrador" automaticamente
- Fazer login automático após criação

### Níveis de Permissão (RBAC)

**Administrador:**
- Tudo que Operador pode fazer +
- Gerenciar usuários (criar, editar, desativar)
- Acessar logs de auditoria completos
- Deletar instrumentos, calibrações, movimentações
- Exportar dados sensíveis
- Configurações avançadas do sistema

**Operador:**
- Cadastrar novos instrumentos
- Editar instrumentos (exceto deletar)
- Registrar calibrações
- Registrar movimentações (retirada/devolução)
- Registrar manutenções
- Gerar relatórios padrão
- Ver seus próprios logs

**Visualizador:**
- Apenas consultar instrumentos
- Gerar relatórios padrão (sem dados sensíveis)
- Ver status de calibrações
- Buscar e filtrar instrumentos
- NÃO pode editar nada

### Gestão de Usuários (Página Exclusiva Admin)

Criar página `/usuarios` acessível apenas para Administradores:

**Lista de Usuários:**
- Tabela com: Nome, Usuário, Perfil, Status, Último acesso
- Filtros: Por perfil, Por status (ativo/inativo)
- Busca por nome ou usuário
- Botões de ação: Editar, Desativar/Ativar, Resetar senha

**Adicionar Novo Usuário:**
- Modal ou página com formulário:
  - Nome completo*
  - Nome de usuário* (único, sem espaços)
  - Email (opcional)
  - Senha inicial* (mínimo 8 caracteres)
  - Confirmar senha*
  - Perfil* (dropdown: Administrador, Operador, Visualizador)
  - Status (ativo por padrão)
- Validações:
  - Nome de usuário não pode existir
  - Senha forte (letra maiúscula, minúscula, número)
- Registrar no log: "Admin [nome] criou usuário [novo_usuario]"

**Editar Usuário:**
- Alterar nome completo
- Alterar email
- Alterar perfil
- Ativar/desativar
- NÃO pode alterar nome de usuário (por segurança)
- Registrar todas as alterações no log

**Resetar Senha:**
- Admin pode resetar senha de qualquer usuário
- Gerar senha temporária aleatória (ex: "Temp2026@123")
- Mostrar senha temporária em modal (copiar para área de transferência)
- Forçar usuário a alterar senha no próximo login
- Registrar no log: "Admin [nome] resetou senha de [usuario]"

**Desativar Usuário:**
- Não deleta, apenas marca como inativo
- Usuário inativo não pode fazer login
- Mantém histórico de ações do usuário nos logs
- Pode ser reativado depois

### Gestão de Sessão

**Timeout Automático:**
- Configurável: 5, 10, 15, 30 minutos de inatividade
- Padrão: 15 minutos
- Detectar inatividade: sem movimento do mouse, sem cliques, sem digitação
- 1 minuto antes de expirar: mostrar modal de aviso
```
  ⏰ Sua sessão expira em 1 minuto
  Você será desconectado por inatividade.
  [Continuar Conectado] [Fazer Logout]

Ao expirar: logout automático + mensagem "Sessão expirada por inatividade"

Indicador de Sessão:

No header, mostrar: "Sessão expira em: 14:35" (atualiza a cada minuto)
Ou ícone de relógio com tooltip

Logout Manual:

Botão "Sair" visível em todas as páginas (header/menu)
Ao clicar: confirmar "Deseja realmente sair?"
Limpar sessionStorage
Redirecionar para /login
Registrar no log: "[usuario] fez logout"

Segurança da Senha:

Senhas armazenadas com hash bcrypt (ou alternativa segura em JS)
NUNCA armazenar senha em texto plano
Função para validar senha:

javascript  function validarSenha(senhaDigitada, hashArmazenado) {
    // usar bcrypt.compare ou similar
  }
```

---

## 📊 FUNCIONALIDADES PRINCIPAIS

### 1. Dashboard (Página Inicial Pós-Login)

**Cards de Indicadores (grandes e visíveis):**
```
┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐
│ Total           │ │ Disponíveis     │ │ Em Uso          │ │ Cal. Vencidas   │
│ 70 instrumentos │ │ 45 instrumentos │ │ 18 instrumentos │ │ 7 instrumentos  │
└─────────────────┘ └─────────────────┘ └─────────────────┘ └─────────────────┘
```

**Card de Backup (permanente):**
```
┌────────────────────────────────────────┐
│ 💾 STATUS DO BACKUP                     │
│ Último backup: há 3 dias               │
│ Próximo recomendado: em 4 dias         │
│ [Fazer Backup Agora]                   │
└────────────────────────────────────────┘
```
- Verde: backup OK
- Amarelo: backup com atenção
- Vermelho: backup urgente

**Alertas Prioritários:**
```
⚠️ ATENÇÃO
- 7 instrumentos com calibração vencida
- 12 instrumentos vencem nos próximos 30 dias
- 3 instrumentos em uso há mais de 15 dias
[Ver Detalhes]
Gráficos:

Pizza: Distribuição por status (disponível, em uso, vencido, manutenção)
Barras: Calibrações por mês (últimos 6 meses + próximos 6 meses)
Linha: Instrumentos cadastrados ao longo do tempo

Acesso Rápido:

Botão grande: "Cadastrar Novo Instrumento"
Botão: "Registrar Calibração"
Botão: "Registrar Movimentação"

Lista de Próximas Calibrações:

Tabela dos 10 instrumentos que vencem primeiro
Colunas: ID, Nome, Vence em, [Botão: Registrar Calibração]


2. Cadastro de Instrumentos
Formulário Completo:
Seção: Identificação (obrigatória)

ID/TAG* (alfanumérico, único, ex: "PAQ-001")
Nome/Tipo* (ex: "Paquímetro Digital")
Fabricante* (ex: "Mitutoyo")
Modelo (ex: "500-196-30")
Número de Série (ex: "12345678")

Seção: Especificações Técnicas

Unidade de Medição (dropdown: mm, cm, m, kg, g, bar, psi, °C, °F, N, Nm, etc + "Outra")
Faixa de Medição (Min: ___ Max: ___ )
Resolução (ex: "0.01 mm")
Classe de Exatidão/Precisão (ex: "±0.02 mm")
Tipo de Instrumento (dropdown: Dimensional, Massa, Pressão, Temperatura, Torque, Elétrico, Outro)

Seção: Localização e Gestão

Localização Física (ex: "Sala de Metrologia - Armário 3")
Departamento/Centro de Custo (dropdown configurável)
Responsável (dropdown de usuários ou texto livre)
Data de Aquisição (date picker)
Valor de Aquisição (opcional, número com R$)

Seção: Calibração

Requer Calibração? (checkbox, padrão: sim)
Periodicidade (número + dropdown: meses/anos)
Laboratório Padrão (texto livre ou dropdown)

Seção: Documentação

Foto do Instrumento (upload ou captura, armazenar em base64)
Manual/Certificado (upload, armazenar em base64)
Observações Gerais (textarea)

Status Inicial:

Dropdown: Disponível (padrão), Em manutenção, Inativo

Botões:

[Salvar] [Salvar e Cadastrar Calibração] [Cancelar]

Validações:

ID único (verificar se já existe)
Campos obrigatórios preenchidos
Formato de data válido
Valores numéricos corretos

Após Salvar:

Mensagem de sucesso
Opção: "Cadastrar outro" ou "Ver instrumento"
Registrar no log: "[usuario] cadastrou instrumento [ID]"


3. Gestão de Calibrações
Registrar Nova Calibração:
Modal ou página com formulário:

Instrumento (busca/dropdown com ID e Nome)
Data da Calibração* (date picker, padrão: hoje)
Laboratório Responsável* (texto ou dropdown)
Número do Certificado (texto)
Resultado da Calibração*:

✅ Aprovado
⚠️ Aprovado com Restrições
❌ Reprovado


Próxima Calibração (calculada automaticamente baseado na periodicidade, mas editável)
Certificado Digital (upload PDF/imagem, salvar em base64)
Observações (textarea)
Custo (opcional, R$)

Validações:

Data da calibração não pode ser futura
Se "Reprovado", perguntar se instrumento deve ficar inativo
Próxima calibração deve ser posterior à atual

Após Salvar:

Atualizar status do instrumento
Se aprovado: status verde "Calibração em dia"
Registrar no log: "[usuario] registrou calibração do instrumento [ID]"
Notificar se houver restrições

Agenda de Calibrações (Página):
Visão em calendário e lista:
Modo Lista:

Filtros:

Período (próximos 7, 30, 90 dias ou custom)
Status (vencidas, a vencer, em dia)
Tipo de instrumento
Departamento


Tabela:

ID | Nome | Última Calibração | Próxima | Status | Dias Restantes | [Ações]


Ordenação por qualquer coluna
Cores:

🔴 Vencida (vermelho)
🟡 Vence em < 30 dias (amarelo)
🟢 Em dia (verde)



Modo Calendário:

Mostrar mês atual
Marcar dias com calibrações vencendo
Clicar no dia: ver instrumentos daquele dia
Navegação entre meses

Histórico de Calibrações (por Instrumento):

Na página de detalhes do instrumento
Timeline vertical com todas as calibrações
Para cada calibração:

Data
Laboratório
Resultado
Certificado (link para ver)
Usuário que registrou
[Botão: Ver Certificado] [Editar] [Deletar - apenas admin]




4. Controle de Movimentação (Retirada/Devolução)
Registrar Retirada:
Modal/formulário:

Instrumento* (busca por ID ou nome)
Responsável pela Retirada* (dropdown de usuários ou texto livre)
Data/Hora de Retirada* (datetime picker, padrão: agora)
Projeto/OS/Serviço (texto)
Local de Uso (texto, ex: "Linha de produção 2")
Previsão de Devolução (date picker)
Observações (textarea)

Validações:

Instrumento deve estar disponível
Instrumento não pode estar com calibração vencida (avisar, mas permitir se admin)
Data de retirada não pode ser futura

Após Salvar:

Mudar status do instrumento para "Em uso"
Registrar movimentação no log
Se previsão de devolução < 7 dias: adicionar lembrete

Registrar Devolução:
Na lista de instrumentos em uso, botão [Devolver]:

Data/Hora de Devolução* (datetime picker, padrão: agora)
Condições de Retorno*:

✅ Perfeito estado
⚠️ Com ressalvas (especificar)
❌ Necessita manutenção


Observações (textarea)

Após Devolver:

Mudar status para "Disponível" (ou "Em manutenção" se necessário)
Atualizar movimentação com data de devolução
Registrar no log
Se condições ruins: sugerir registrar manutenção

Histórico de Movimentações:
Página /movimentacoes com:
Filtros:

Período
Status (em aberto, devolvidos)
Responsável
Instrumento
Projeto

Tabela:

ID Movimentação | Instrumento | Responsável | Retirada | Prev. Devolução | Devolução Real | Status | Dias em Uso | [Ações]

Indicadores:

Instrumentos em uso no momento: X
Média de dias em uso: Y
Devoluções atrasadas: Z

Exportar:

Excel, CSV, PDF


5. Registro de Manutenções
Registrar Manutenção:
Formulário:

Instrumento* (busca)
Tipo de Manutenção*:

🔧 Preventiva
🚨 Corretiva
🔄 Revisão
⚙️ Ajuste


Data da Manutenção* (date picker)
Descrição do Problema/Serviço* (textarea)
Executado Por (interno/empresa externa)
Empresa Responsável (se externa)
Peças Trocadas (textarea, lista)
Custo Total (R$, opcional)
Status Pós-Manutenção*:

✅ Liberado para uso
🔄 Necessita nova intervenção
❌ Descartado/Baixa


Comprovante/Nota (upload PDF)
Observações (textarea)

Após Salvar:

Se necessário nova intervenção: manter status "Em manutenção"
Se liberado: mudar para "Disponível" (mas precisa calibrar se aplicável)
Se descartado: marcar instrumento como "Inativo - Descartado"
Registrar no log

Histórico de Manutenções:

Na página de detalhes do instrumento
Listar todas as manutenções
Totalizador de custos de manutenção
Média de tempo entre manutenções


6. Sistema de Log e Auditoria Completo
Registrar TUDO Automaticamente:
Criar função que registra log a cada ação:
javascriptfunction registrarLog(acao, detalhes, instrumentoId = null) {
  const log = {
    id: gerarUUID(),
    timestamp: new Date().toISOString(),
    usuario: usuarioLogado.nome,
    usuario_id: usuarioLogado.id,
    acao: acao,
    detalhes: detalhes,
    instrumento_id: instrumentoId,
    ip: null, // navegador não tem acesso, deixar null
  };
  
  const logs = JSON.parse(localStorage.getItem('app_logs') || '[]');
  logs.push(log);
  localStorage.setItem('app_logs', JSON.stringify(logs));
}
```

**Tipos de Ações a Registrar:**

**Autenticação:**
- `login_sucesso` - "Usuário fez login"
- `login_falha` - "Tentativa de login falhou (usuário: X)"
- `logout` - "Usuário fez logout"
- `sessao_expirada` - "Sessão expirou por inatividade"

**Instrumentos:**
- `instrumento_criado` - "Criou instrumento [ID]: [Nome]"
- `instrumento_editado` - "Editou instrumento [ID]: campo [X] de [antes] para [depois]"
- `instrumento_deletado` - "Deletou instrumento [ID]: [Nome]" (apenas admin)
- `instrumento_status_mudou` - "Status do [ID] mudou de [X] para [Y]"

**Calibrações:**
- `calibracao_registrada` - "Registrou calibração do [ID]: [Aprovado/Reprovado]"
- `calibracao_editada` - "Editou calibração #[num] do [ID]"
- `calibracao_deletada` - "Deletou calibração #[num] do [ID]"

**Movimentações:**
- `retirada_registrada` - "Retirou [ID] para [responsável/projeto]"
- `devolucao_registrada` - "Devolveu [ID] em [condições]"
- `movimentacao_editada` - "Editou movimentação #[num]"

**Manutenções:**
- `manutencao_registrada` - "Registrou manutenção [tipo] no [ID]"
- `manutencao_editada` - "Editou manutenção #[num]"

**Usuários:**
- `usuario_criado` - "Admin criou usuário [novo_usuario] com perfil [X]"
- `usuario_editado` - "Admin editou usuário [usuario]: [mudanças]"
- `usuario_desativado` - "Admin desativou usuário [usuario]"
- `usuario_ativado` - "Admin ativou usuário [usuario]"
- `senha_resetada` - "Admin resetou senha de [usuario]"
- `senha_alterada` - "Usuário alterou sua própria senha"

**Backup:**
- `backup_realizado` - "Realizou backup do sistema"
- `backup_restaurado` - "Restaurou backup de [data]: [X] instrumentos"

**Exportações:**
- `relatorio_exportado` - "Exportou relatório [tipo] em [formato]"
- `dados_exportados` - "Exportou dados [tipo] em [formato]"

**Sistema:**
- `configuracao_alterada` - "Alterou configuração [X] de [antes] para [depois]"
- `acesso_negado` - "Tentou acessar [recurso] sem permissão"

**Página de Logs (Apenas Admin):**

Rota: `/logs`

**Filtros Avançados:**
- **Período**: Hoje, Últimos 7 dias, Últimos 30 dias, Custom (data início/fim)
- **Usuário**: Dropdown com todos os usuários
- **Tipo de Ação**: Dropdown com todas as categorias
- **Instrumento**: Busca por ID específico
- **Busca Livre**: buscar em "detalhes"

**Tabela de Logs:**
- Data/Hora | Usuário | Ação | Detalhes | Instrumento | [Ver Contexto]
- Ordenação: mais recentes primeiro (padrão)
- Paginação: 50 logs por página
- Cores:
  - 🔴 Falhas de login, acessos negados
  - 🟡 Edições, deleções
  - 🔵 Criações
  - ⚪ Consultas, exportações

**Exportar Logs:**
- Botão "Exportar Logs Filtrados"
- Formatos: Excel, CSV
- Incluir todos os campos

**Logs por Instrumento:**

Na página de detalhes de cada instrumento, aba "Histórico Completo":

**Timeline Visual:**
```
📅 15/01/2026 14:30 - João Silva
   ✏️ Editou: Alterou localização de "Armário 1" para "Armário 3"

📅 10/01/2026 09:15 - Maria Santos
   ✅ Registrou calibração: Aprovado (Cert: CAL-2026-001)

📅 05/01/2026 16:45 - Pedro Costa
   📤 Devolveu instrumento: Perfeito estado

📅 03/01/2026 08:00 - Pedro Costa
   📥 Retirou instrumento: Projeto XYZ-2026

📅 28/12/2025 10:00 - Admin Sistema
   ➕ Cadastrou instrumento: PAQ-001
Filtros na Timeline:

Mostrar apenas: Calibrações | Movimentações | Edições | Tudo
Período


7. Busca e Filtros Avançados
Busca Global (Header):

Campo de busca visível em todas as páginas
Buscar em tempo real (debounce 300ms)
Busca por:

ID/TAG do instrumento
Nome do instrumento
Fabricante
Modelo
Número de série


Mostrar resultados em dropdown
Clicar no resultado: ir para página do instrumento

Página de Instrumentos - Filtros Laterais:
Barra de Filtros (sidebar ou colapsável):

Status de Calibração:

☐ Em dia (verde)
☐ Vence em 30 dias (amarelo)
☐ Vencida (vermelho)
☐ Não requer calibração


Disponibilidade:

☐ Disponível
☐ Em uso
☐ Em manutenção
☐ Inativo


Tipo de Instrumento:

☐ Dimensional
☐ Massa
☐ Pressão
☐ Temperatura
☐ Torque
☐ Elétrico
☐ Outro


Departamento:

☐ (listar todos os departamentos cadastrados)


Localização:

☐ (listar todas as localizações)


Fabricante:

☐ (listar todos os fabricantes)


Unidade de Medição:

☐ mm, cm, m, kg, bar, etc


Faixa de Valor de Aquisição:

De R$ ___ até R$ ___



Aplicar Filtros:

Atualizar tabela em tempo real conforme seleciona
Mostrar quantos instrumentos correspondem aos filtros
Botão "Limpar Filtros"

Salvar Filtros Favoritos:

Botão "Salvar esta combinação de filtros"
Dar nome ao filtro (ex: "Instrumentos Críticos Vencidos")
Listar filtros salvos em dropdown
Aplicar filtro salvo com 1 clique

Ordenação da Tabela:

Clicar no header de qualquer coluna para ordenar
Seta indicando ordem (↑ crescente, ↓ decrescente)
Colunas ordenáveis:

ID
Nome
Fabricante
Tipo
Status
Próxima Calibração (data)
Última Calibração
Localização
Data de Aquisição

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://gilab.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/349c75d4-89bc-43ea-b56c-723dfba2096b).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
