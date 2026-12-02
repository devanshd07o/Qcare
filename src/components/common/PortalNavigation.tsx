import { useId, useState, type ReactNode } from 'react';
import { Menu } from 'lucide-react';

interface Destination {
  id: string;
  label: string;
  icon: ReactNode;
  detail?: string;
  count?: number;
}

export function PortalNavigation({ title, context, items, active, onSelect, children }: {
  title: string;
  context: string;
  items: Destination[];
  active: string;
  onSelect: (id: string) => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const navId = useId();
  return (
    <div className="grid md:grid-cols-[216px_minmax(0,1fr)] gap-4 xl:gap-6 items-start">
      <aside className="md:sticky md:top-20 bg-[#102A43] text-white rounded-lg overflow-hidden print:hidden">
        <div className="p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-slate-300">{title}</p>
            <p className="mt-1 font-semibold">{context}</p>
          </div>
          <button type="button" aria-label={title} aria-expanded={open} aria-controls={navId}
            onClick={() => setOpen(!open)} className="md:hidden p-3 rounded border border-white/30">
            <Menu size={18} />
          </button>
        </div>
        <nav aria-label={title} id={navId} className={`${open ? 'block' : 'hidden'} md:block border-t border-white/15 p-2 md:max-h-[calc(100vh-12rem)] overflow-auto`}>
          {items.map(item => (
            <button type="button" key={item.id} aria-current={item.id === active ? 'page' : undefined}
              className={`flex w-full gap-3 items-center text-left px-3 py-3 rounded-md text-sm hover:bg-white/15 ${item.id === active ? 'bg-white/15 text-white' : 'text-slate-200'}`}
              onClick={() => { onSelect(item.id); setOpen(false); }}>
              {item.icon}
              <span className="flex-1">{item.label}{item.detail && <small className="block text-slate-300">{item.detail}</small>}</span>
              {item.count !== undefined && <span className="tabular-nums text-xs">{item.count}</span>}
            </button>
          ))}
        </nav>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
