
# Plano: Corrigir Layout do Modal "Editar Tipo de Instrumento"

## Diagnóstico

Identifiquei a causa raiz do problema:

| Componente | Problema |
|------------|----------|
| `DialogContent` (dialog.tsx) | Usa `display: grid` por padrão, que conflita com `flex flex-col` |
| Sticky footer | O `grid` não permite que o `sticky` funcione corretamente |
| Padding | O `p-6` base do DialogContent pode conflitar com `p-0` customizado |

### Estrutura atual do modal (InstrumentTypes.tsx):
```text
DialogContent (grid + flex flex-col + p-0) <-- conflito aqui
  DialogHeader (px-6 pt-6)
  div.flex-1.overflow-y-auto (corpo com scroll)
  DialogFooter.sticky.bottom-0 (não funciona por causa do grid pai)
```

## Correção Proposta

### Arquivo 1: `src/components/ui/dialog.tsx`

Remover o `grid` padrão do `DialogContent` para que os modais que usam `flex flex-col` funcionem corretamente:

**Antes (linha 38-39):**
```tsx
"fixed left-[50%] top-[50%] z-50 grid w-full max-w-lg..."
```

**Depois:**
```tsx
"fixed left-[50%] top-[50%] z-50 w-full max-w-lg..."
```

Também remover o `p-6` padrão para permitir controle total do padding pelos modais customizados, ou alternativamente, garantir que o `p-0` sobrescreva corretamente.

### Arquivo 2: `src/pages/InstrumentTypes.tsx`

Ajustar a estrutura do modal para garantir que o layout funcione:

**Mudanças:**
1. Manter `flex flex-col` no `DialogContent`
2. Adicionar `min-h-0` no container do corpo para permitir scroll correto
3. Garantir que o `DialogFooter` tenha estilos corretos para ficar fixo

**Estrutura corrigida:**
```text
DialogContent (flex flex-col, max-h-[85vh], p-0)
  DialogHeader (shrink-0, padding)
  div (flex-1, overflow-y-auto, min-h-0) <-- corpo com scroll
  DialogFooter (shrink-0, sticky, bg-background, border-t) <-- sempre visível
```

## Detalhes Técnicos

### Mudança 1 - dialog.tsx (linha 38-39)
- Remover `grid` da classe base do `DialogContent`
- Isso permite que modais usem `flex` ou `grid` conforme necessário

### Mudança 2 - InstrumentTypes.tsx (linhas 338, 351, 489)
- Adicionar `min-h-0` no div do corpo para permitir shrink
- Garantir `shrink-0` no Header e Footer para não comprimir
- O footer já tem `sticky bottom-0 bg-background border-t` (está correto)

## Impacto

- **Baixo risco**: A remoção do `grid` padrão não quebra modais existentes que não dependem dele
- **Consistência**: Todos os modais com scroll + footer fixo funcionarão corretamente
- **Sem mudança de versão**: Correção de bug de layout apenas

## Arquivos a Modificar

1. `src/components/ui/dialog.tsx` - Remover `grid` da classe base
2. `src/pages/InstrumentTypes.tsx` - Ajustar classes do modal para layout correto
