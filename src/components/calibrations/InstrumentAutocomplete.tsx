import { useState, useMemo, useEffect, useRef } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { naturalCompare } from '@/lib/utils';
import { CheckCircle2, XCircle, Search } from 'lucide-react';
import type { Instrument } from '@/types';

interface InstrumentAutocompleteProps {
  instruments: Instrument[];
  selectedId: string;
  onSelect: (id: string) => void;
}

export default function InstrumentAutocomplete({ instruments, selectedId, onSelect }: InstrumentAutocompleteProps) {
  const [query, setQuery] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(-1);
  const listRef = useRef<HTMLDivElement>(null);

  // Filter out discarded/inactive/deleted instruments
  const availableInstruments = useMemo(() => {
    return instruments.filter(i => 
      i.status !== 'descartado' && 
      i.status !== 'inativo' &&
      !(i as any).deletedAt
    );
  }, [instruments]);

  // Set query from selectedId on mount/change
  useEffect(() => {
    if (selectedId) {
      const inst = instruments.find(i => i.id === selectedId);
      if (inst) setQuery(`${inst.tag} - ${inst.nome}`);
    } else {
      setQuery('');
    }
  }, [selectedId, instruments]);

  const normalize = (str: string) =>
    str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  const suggestions = useMemo(() => {
    if (!query.trim() || selectedId) return [];
    const q = normalize(query);
    return availableInstruments
      .filter(i => normalize(i.tag).includes(q) || normalize(i.nome).includes(q))
      .sort((a, b) => naturalCompare(a.tag, b.tag))
      .slice(0, 20);
  }, [query, selectedId, availableInstruments]);

  const isValid = !!selectedId;
  const isInvalid = query.trim().length > 0 && !selectedId;

  const handleSelect = (inst: Instrument) => {
    onSelect(inst.id);
    setQuery(`${inst.tag} - ${inst.nome}`);
    setShowSuggestions(false);
    setHighlightIndex(-1);
  };

  const handleClear = () => {
    setQuery('');
    onSelect('');
    setShowSuggestions(false);
    setHighlightIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!showSuggestions || suggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIndex(prev => Math.min(prev + 1, suggestions.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIndex(prev => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter' && highlightIndex >= 0) {
      e.preventDefault();
      handleSelect(suggestions[highlightIndex]);
    } else if (e.key === 'Escape') {
      setShowSuggestions(false);
    }
  };

  // Scroll highlighted item into view
  useEffect(() => {
    if (highlightIndex >= 0 && listRef.current) {
      const item = listRef.current.children[highlightIndex] as HTMLElement;
      item?.scrollIntoView({ block: 'nearest' });
    }
  }, [highlightIndex]);

  return (
    <div>
      <Label>Instrumento *</Label>
      <div className="relative mt-1">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Digite o código (TAG) ou nome..."
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (selectedId) onSelect('');
            setShowSuggestions(true);
            setHighlightIndex(-1);
          }}
          onFocus={() => { if (!selectedId) setShowSuggestions(true); }}
          onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
          onKeyDown={handleKeyDown}
          className={`pl-9 pr-10 ${
            isValid ? 'border-green-500' :
            isInvalid ? 'border-destructive' : ''
          }`}
        />
        {isValid && (
          <button
            type="button"
            onClick={handleClear}
            className="absolute right-3 top-1/2 -translate-y-1/2"
            title="Limpar seleção"
          >
            <CheckCircle2 className="h-4 w-4 text-green-500" />
          </button>
        )}
        {isInvalid && (
          <XCircle className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-destructive" />
        )}

        {showSuggestions && !selectedId && query.trim() && (
          <div
            ref={listRef}
            className="absolute z-50 w-full mt-1 bg-popover border border-border rounded-md shadow-lg max-h-48 overflow-y-auto"
          >
            {suggestions.length === 0 ? (
              <div className="px-3 py-2 text-sm text-muted-foreground">
                Nenhum instrumento encontrado
              </div>
            ) : (
              suggestions.map((inst, idx) => (
                <div
                  key={inst.id}
                  className={`px-3 py-2 cursor-pointer flex items-center gap-2 ${
                    idx === highlightIndex ? 'bg-accent text-accent-foreground' : 'hover:bg-muted'
                  }`}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelect(inst);
                  }}
                >
                  <span className="font-mono font-medium">{inst.tag}</span>
                  <span className="text-muted-foreground text-sm">- {inst.nome}</span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
      {isInvalid && (
        <p className="text-sm text-destructive mt-1">Instrumento não encontrado</p>
      )}
    </div>
  );
}
