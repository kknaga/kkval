"use client";

import { useRef, useState, type ReactNode } from "react";

export interface SectionTabItem {
  id: string;
  label: string;
  content: ReactNode;
}

interface SectionTabsProps {
  ariaLabel: string;
  items: SectionTabItem[];
  defaultId?: string;
}

export function SectionTabs({
  ariaLabel,
  items,
  defaultId,
}: SectionTabsProps) {
  const [activeId, setActiveId] = useState<string>(
    defaultId ?? items[0]?.id ?? "",
  );
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  if (items.length === 0) return null;

  function handleKeyDown(
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number,
  ) {
    let targetIdx: number | null = null;
    if (e.key === "ArrowRight") targetIdx = (idx + 1) % items.length;
    else if (e.key === "ArrowLeft")
      targetIdx = (idx - 1 + items.length) % items.length;
    else if (e.key === "Home") targetIdx = 0;
    else if (e.key === "End") targetIdx = items.length - 1;

    if (targetIdx !== null) {
      e.preventDefault();
      setActiveId(items[targetIdx].id);
      tabRefs.current[targetIdx]?.focus();
    }
  }

  return (
    <section className="space-y-6">
      <div
        role="tablist"
        aria-label={ariaLabel}
        className="flex flex-wrap gap-1 border-b border-[var(--border-subtle)]"
      >
        {items.map((item, idx) => {
          const selected = activeId === item.id;
          return (
            <button
              key={item.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              id={`tab-${item.id}`}
              aria-selected={selected}
              aria-controls={`panel-${item.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActiveId(item.id)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={`relative px-4 py-2.5 font-mono text-xs transition-colors cursor-pointer whitespace-nowrap ${
                selected
                  ? "font-semibold text-[var(--text-primary)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              {item.label}
              {selected && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--text-primary)]"
                />
              )}
            </button>
          );
        })}
      </div>

      {items.map((item) => {
        const selected = activeId === item.id;
        return (
          <div
            key={item.id}
            role="tabpanel"
            id={`panel-${item.id}`}
            aria-labelledby={`tab-${item.id}`}
            hidden={!selected}
          >
            {selected ? item.content : null}
          </div>
        );
      })}
    </section>
  );
}
