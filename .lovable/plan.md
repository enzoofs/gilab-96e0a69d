

## Plano: Completar Exibição e Importação de Campos Técnicos do Instrumento

### Resumo
Adicionar campos Tecnologia e Faixa de Trabalho na página de detalhes do instrumento, no formulário de cadastro/edição, e garantir que a importação via planilha mapeie corretamente todos os campos técnicos incluindo Fabricante.

---

## FASE 1: ATUALIZAR PÁGINA DE DETALHES DO INSTRUMENTO

**Arquivo:** `src/pages/InstrumentDetail.tsx`

### Alterações na Tab "Informações"

Na seção de informações (linhas 165-186), adicionar os campos que estão faltando:

```
Atual:
- Fabricante, Modelo, Número de Série, Unidade de Medição, Observações

Novo (ordem proposta):
- Fabricante
- Modelo
- Número de Série
- Tipo (já existe como card, mas pode exibir aqui também)
- Unidade de Medição
- Faixa de Trabalho ← NOVO
- Tecnologia ← NOVO
- Observações
```

Implementação:

```typescript
<div>
  <p className="text-sm text-muted-foreground">Faixa de Trabalho</p>
  <p className="font-medium">{instrument.faixa || '-'}</p>
</div>
<div>
  <p className="text-sm text-muted-foreground">Tecnologia</p>
  <p className="font-medium">
    {instrument.tecnologia === 'digital' ? 'Digital' : 
     instrument.tecnologia === 'analogico' ? 'Analógico' : '-'}
  </p>
</div>
```

---

## FASE 2: ATUALIZAR FORMULÁRIO DE CADASTRO/EDIÇÃO

**Arquivo:** `src/pages/Instruments.tsx`

### 2.1 Expandir Estado do Formulário

Adicionar campos ao `formData` (linha 55-63):

```typescript
const [formData, setFormData] = useState({
  tag: '',
  nome: '',
  tipo: 'dimensional' as InstrumentType,
  localAtualId: '',
  status: 'disponivel' as InstrumentStatus,
  observacoes: '',
  fabricante: '',
  faixa: '',              // ← NOVO
  tecnologia: '' as InstrumentTechnology | '',  // ← NOVO
  unidadeMedicao: 'outro' as MeasurementUnit,   // ← NOVO
});
```

### 2.2 Atualizar `openCreateDialog`

Linha 84-96 - Adicionar campos novos com valores padrão:

```typescript
setFormData({
  tag: '',
  nome: '',
  tipo: 'dimensional',
  localAtualId: '',
  status: 'disponivel',
  observacoes: '',
  fabricante: '',
  faixa: '',
  tecnologia: '',
  unidadeMedicao: 'outro',
});
```

### 2.3 Atualizar `openEditDialog`

Linha 98-109 - Carregar valores do instrumento:

```typescript
setFormData({
  tag: instrument.tag,
  nome: instrument.nome,
  tipo: instrument.tipo,
  localAtualId: instrument.localAtualId || '',
  status: instrument.status,
  observacoes: instrument.observacoes || '',
  fabricante: instrument.fabricante || '',
  faixa: instrument.faixa || '',
  tecnologia: instrument.tecnologia || '',
  unidadeMedicao: instrument.unidadeMedicao || 'outro',
});
```

### 2.4 Atualizar `handleSubmit`

Linhas 126-159 - Incluir novos campos na criação/edição:

```typescript
// Na edição:
updateInstrument(editingInstrument.id, {
  // ... campos existentes
  faixa: formData.faixa.trim() || undefined,
  tecnologia: formData.tecnologia || undefined,
  unidadeMedicao: formData.unidadeMedicao,
});

// Na criação:
const newInstrument: Instrument = {
  // ... campos existentes
  faixa: formData.faixa.trim() || undefined,
  tecnologia: formData.tecnologia || undefined,
  unidadeMedicao: formData.unidadeMedicao,
};
```

### 2.5 Adicionar Campos no Formulário UI

Após o campo "Local Atual", adicionar:

```typescript
{/* Nova linha com Faixa e Unidade */}
<div className="grid grid-cols-2 gap-4">
  <div>
    <Label htmlFor="faixa">Faixa de Trabalho</Label>
    <Input
      id="faixa"
      value={formData.faixa}
      onChange={(e) => setFormData(prev => ({ ...prev, faixa: e.target.value }))}
      placeholder="Ex: 0-150 mm"
    />
  </div>
  <div>
    <Label htmlFor="unidadeMedicao">Unidade de Medição</Label>
    <Select
      value={formData.unidadeMedicao}
      onValueChange={(value: MeasurementUnit) => setFormData(prev => ({ ...prev, unidadeMedicao: value }))}
    >
      <SelectTrigger>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {MEASUREMENT_UNITS.map(u => (
          <SelectItem key={u.value} value={u.value}>{u.label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  </div>
</div>

{/* Campo Tecnologia */}
<div>
  <Label htmlFor="tecnologia">Tecnologia</Label>
  <Select
    value={formData.tecnologia || "none"}
    onValueChange={(value) => setFormData(prev => ({ 
      ...prev, 
      tecnologia: value === "none" ? '' : value as InstrumentTechnology 
    }))}
  >
    <SelectTrigger>
      <SelectValue placeholder="Selecione..." />
    </SelectTrigger>
    <SelectContent>
      <SelectItem value="none">Não especificado</SelectItem>
      <SelectItem value="analogico">Analógico</SelectItem>
      <SelectItem value="digital">Digital</SelectItem>
    </SelectContent>
  </Select>
</div>
```

### 2.6 Adicionar Constante MEASUREMENT_UNITS

```typescript
const MEASUREMENT_UNITS: { value: MeasurementUnit; label: string }[] = [
  { value: 'mm', label: 'mm (milímetro)' },
  { value: 'cm', label: 'cm (centímetro)' },
  { value: 'm', label: 'm (metro)' },
  { value: 'kg', label: 'kg (quilograma)' },
  { value: 'g', label: 'g (grama)' },
  { value: 'bar', label: 'bar' },
  { value: 'psi', label: 'psi' },
  { value: '°C', label: '°C (Celsius)' },
  { value: '°F', label: '°F (Fahrenheit)' },
  { value: 'N', label: 'N (Newton)' },
  { value: 'Nm', label: 'Nm (Newton-metro)' },
  { value: 'V', label: 'V (Volt)' },
  { value: 'A', label: 'A (Ampere)' },
  { value: 'Ω', label: 'Ω (Ohm)' },
  { value: 'outro', label: 'Outro' },
];
```

---

## FASE 3: CORRIGIR IMPORTAÇÃO VIA PLANILHA

**Arquivo:** `src/components/import/ImportDataDialog.tsx`

### 3.1 Adicionar Coluna Fabricante no Parser

Na função `parseInstrumentsSheet` (linha 160+), adicionar busca pela coluna "fabricante":

```typescript
const fabricanteIndex = findColumnIndex(headers, 'fabricante', 'marca', 'manufacturer');
```

### 3.2 Extrair Valor do Fabricante

Na iteração de linhas (linha 185+):

```typescript
const fabricante = fabricanteIndex !== -1 ? String(row[fabricanteIndex] || '').trim() : undefined;
```

### 3.3 Adicionar Fabricante ao ParsedInstrument Interface

```typescript
interface ParsedInstrument {
  // ... campos existentes
  fabricante?: string;  // ← ADICIONAR
}
```

### 3.4 Atualizar Criação do Instrumento

Na função `handleImport` (linha 399-414), usar o fabricante da planilha:

```typescript
const instrument: Instrument = {
  // ... outros campos
  fabricante: item.fabricante || '',  // ← USAR VALOR DA PLANILHA
};
```

### 3.5 Melhorar Normalização de Tecnologia

Atualizar o código que normaliza tecnologia para aceitar variações com acentos:

```typescript
// Normalizar tecnologia
let tecnologia: InstrumentTechnology | undefined;
const tecnologiaLower = (item.tecnologia || '').toLowerCase()
  .normalize('NFD').replace(/[\u0300-\u036f]/g, ''); // Remove acentos

if (tecnologiaLower === 'analogico' || tecnologiaLower === 'analog') {
  tecnologia = 'analogico';
} else if (tecnologiaLower === 'digital') {
  tecnologia = 'digital';
}
```

---

## FASE 4: MAPEAMENTO COMPLETO DA PLANILHA

### Estrutura Esperada da Planilha "Instrumentos":

| Coluna Planilha | Campo Sistema | Obrigatório |
|-----------------|---------------|-------------|
| codigo/código/tag | tag | Sim |
| descricao/descrição/nome | nome | Sim |
| tipo | tipo | Não (padrão: outro) |
| status | status | Não (padrão: disponivel) |
| local/maquina/setor | localAtualId | Não |
| fabricante/marca | fabricante | Não |
| faixa/range | faixa | Não |
| unidade/unit | unidadeMedicao | Não (padrão: outro) |
| tecnologia/tech | tecnologia | Não |
| observ/obs/notas | observacoes | Não |

---

## RESUMO DE ARQUIVOS A MODIFICAR

| Arquivo | Alterações |
|---------|------------|
| `src/pages/InstrumentDetail.tsx` | Adicionar exibição de Faixa de Trabalho e Tecnologia na tab Informações |
| `src/pages/Instruments.tsx` | Adicionar campos Faixa, Tecnologia e Unidade no formulário de cadastro/edição; Adicionar constante MEASUREMENT_UNITS |
| `src/components/import/ImportDataDialog.tsx` | Adicionar parsing da coluna Fabricante; Melhorar normalização de Tecnologia |

---

## COMPATIBILIDADE

- **Tipos**: Não há alteração em `src/types/index.ts` - os campos `faixa` e `tecnologia` já existem
- **Backup/Restore**: Campos já são incluídos automaticamente no backup pois fazem parte do objeto Instrument
- **Dados Existentes**: Campos são opcionais (`?`), então instrumentos existentes continuam funcionando
- **Radix Select**: Usar valor "none" para campos opcionais não selecionados (conforme memória técnica)

---

## ORDEM DE IMPLEMENTAÇÃO

1. Atualizar `src/components/import/ImportDataDialog.tsx` - Adicionar parsing de fabricante
2. Atualizar `src/pages/Instruments.tsx` - Expandir formulário com novos campos
3. Atualizar `src/pages/InstrumentDetail.tsx` - Adicionar exibição dos campos

