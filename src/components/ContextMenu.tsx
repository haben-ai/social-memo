import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CheckIcon } from './Icons';
import { cx } from './ui';

export type MenuEntry =
  | { kind: 'item'; label: string; icon?: ReactNode; onSelect: () => void; danger?: boolean; checked?: boolean; disabled?: boolean }
  | { kind: 'label'; label: string }
  | { kind: 'separator' };

interface ContextMenuProps {
  entries: MenuEntry[];
  /** Renders the trigger; spread `props` onto a button. */
  trigger: (props: {
    ref: React.Ref<HTMLButtonElement>;
    onClick: (e: React.MouseEvent) => void;
    'aria-haspopup': 'menu';
    'aria-expanded': boolean;
  }) => ReactNode;
  align?: 'start' | 'end';
  label: string;
}

/**
 * Accessible dropdown menu rendered in a portal (so card overflow never clips it).
 * Arrow keys move, Enter/Space select, Escape/Tab close and return focus to the trigger.
 */
export function ContextMenu({ entries, trigger, align = 'end', label }: ContextMenuProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const close = useCallback((refocus = true) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  }, []);

  useLayoutEffect(() => {
    if (!open || !triggerRef.current || !menuRef.current) return;
    const r = triggerRef.current.getBoundingClientRect();
    const m = menuRef.current.getBoundingClientRect();
    let left = align === 'end' ? r.right - m.width : r.left;
    left = Math.max(8, Math.min(left, window.innerWidth - m.width - 8));
    let top = r.bottom + 4;
    if (top + m.height > window.innerHeight - 8) top = Math.max(8, r.top - m.height - 4);
    setPos({ top, left });
    menuRef.current.querySelector<HTMLElement>('[role^="menuitem"]:not([aria-disabled="true"])')?.focus();
  }, [open, align]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!menuRef.current?.contains(t) && !triggerRef.current?.contains(t)) close(false);
    };
    const onScroll = (e: Event) => {
      if (!menuRef.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', () => close(false), { once: true });
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open, close]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const items = [...(menuRef.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([aria-disabled="true"])') ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(i + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(i - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === 'Tab') {
      close(false);
    }
  };

  return (
    <>
      {trigger({
        ref: triggerRef,
        onClick: (e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        },
        'aria-haspopup': 'menu',
        'aria-expanded': open,
      })}
      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={label}
            onKeyDown={onKeyDown}
            onClick={(e) => e.stopPropagation()}
            style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999 }}
            className="scrollbar-thin fixed z-50 max-h-[min(440px,calc(100vh-16px))] min-w-[210px] overflow-y-auto rounded-lg border border-line bg-surface p-1 text-[13px] text-text shadow-float"
          >
            {entries.map((entry, idx) => {
              if (entry.kind === 'separator') return <div key={idx} role="separator" className="my-1 h-px bg-line" />;
              if (entry.kind === 'label')
                return (
                  <div key={idx} className="px-2.5 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wide text-text-3">
                    {entry.label}
                  </div>
                );
              const isCheck = entry.checked !== undefined;
              return (
                <button
                  key={idx}
                  type="button"
                  role={isCheck ? 'menuitemradio' : 'menuitem'}
                  aria-checked={isCheck ? entry.checked : undefined}
                  aria-disabled={entry.disabled || undefined}
                  tabIndex={-1}
                  onClick={() => {
                    if (entry.disabled) return;
                    close();
                    entry.onSelect();
                  }}
                  className={cx(
                    'flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left outline-none',
                    'hover:bg-surface-2 focus-visible:bg-surface-2 focus:bg-surface-2',
                    entry.danger && 'text-danger',
                    entry.disabled && 'opacity-40',
                  )}
                >
                  <span className="flex w-4 shrink-0 justify-center text-text-3">
                    {isCheck ? entry.checked && <CheckIcon size={14} className="text-accent" /> : entry.icon}
                  </span>
                  <span className="flex-1 truncate">{entry.label}</span>
                </button>
              );
            })}
          </div>,
          document.body,
        )}
    </>
  );
}
