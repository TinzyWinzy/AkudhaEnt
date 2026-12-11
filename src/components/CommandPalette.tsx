import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { ArrowRight, Search } from 'lucide-react';

export interface PaletteDestination {
  key: string;
  label: string;
  description: string;
  icon: ComponentType<{ className?: string }>;
}

interface CommandPaletteProps {
  destinations: PaletteDestination[];
  currentKey?: string;
  onSelect: (key: string) => void;
  onClose: () => void;
}

// One interaction jump to any permitted workspace. Open with the header
// button or Ctrl and K on desktop, filter by typing, then Enter to go.
// Arrow keys move the active item and Escape closes without navigating.
export function CommandPalette({ destinations, currentKey, onSelect, onClose }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return destinations;
    return destinations.filter(item => `${item.label} ${item.description}`.toLowerCase().includes(needle));
  }, [destinations, query]);

  useEffect(() => { setActiveIndex(0); }, [query]);
  useEffect(() => {
    const current = filtered.findIndex(item => item.key === currentKey);
    setActiveIndex(current >= 0 ? current : 0);
    // Opening only, so later filtering keeps its own active item.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const choose = (index: number) => {
    const item = filtered[index];
    if (!item) return;
    onSelect(item.key);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-ink/45 p-4 pt-20 backdrop-blur-sm" onClick={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Jump to workspace"
        className="dialog-enter w-full max-w-lg overflow-hidden rounded-surface border border-line bg-surface shadow-frost"
        onClick={event => event.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-line px-4">
          <Search className="h-5 w-5 shrink-0 text-brand-strong" aria-hidden="true" />
          <input
            ref={inputRef}
            autoFocus
            value={query}
            onChange={event => setQuery(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Escape') { event.preventDefault(); onClose(); }
              if (event.key === 'ArrowDown') { event.preventDefault(); setActiveIndex(i => Math.min(i + 1, filtered.length - 1)); }
              if (event.key === 'ArrowUp') { event.preventDefault(); setActiveIndex(i => Math.max(i - 1, 0)); }
              if (event.key === 'Enter') { event.preventDefault(); choose(activeIndex); }
            }}
            placeholder="Jump to inventory, sourcing, processing…"
            aria-label="Search workspaces"
            aria-expanded="true"
            aria-controls="command-palette-list"
            role="combobox"
            aria-activedescendant={filtered[activeIndex] ? `palette-${filtered[activeIndex].key}` : undefined}
            className="min-h-14 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-muted"
          />
          <kbd className="rounded-control border border-line bg-surface-muted px-2 py-1 text-xs font-bold text-ink-muted">Esc</kbd>
        </div>
        <ul id="command-palette-list" role="listbox" aria-label="Workspaces" className="max-h-80 overflow-y-auto p-2">
          {filtered.map((item, index) => {
            const Icon = item.icon;
            const active = index === activeIndex;
            return (
              <li key={item.key} id={`palette-${item.key}`} role="option" aria-selected={active}>
                <button
                  type="button"
                  tabIndex={-1}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => choose(index)}
                  className={`flex min-h-12 w-full items-center gap-3 rounded-control px-3 text-left ${active ? 'bg-brand-soft text-ink' : 'text-ink-muted'}`}
                >
                  <Icon className={`h-5 w-5 shrink-0 ${active ? 'text-brand-strong' : ''}`} />
                  <span className="min-w-0 flex-1">
                    <strong className="block truncate text-sm">{item.label}</strong>
                    <span className="block truncate text-sm">{item.description}</span>
                  </span>
                  {active && <ArrowRight className="h-4 w-4 shrink-0 text-brand-strong" aria-hidden="true" />}
                </button>
              </li>
            );
          })}
          {filtered.length === 0 && <li className="px-3 py-6 text-center text-sm text-ink-muted">No workspace matches that search.</li>}
        </ul>
      </section>
    </div>
  );
}
