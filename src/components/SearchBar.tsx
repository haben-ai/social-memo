import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { CloseIcon, SearchIcon } from './Icons';
import { Kbd, cx } from './ui';

interface SearchBarProps {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
  /** Focus with "/" or ⌘K / Ctrl+K. */
  globalShortcut?: boolean;
}

export const SearchBar = forwardRef<HTMLInputElement, SearchBarProps>(function SearchBar(
  { value, onChange, placeholder = 'Search posts, authors, notes…', className, globalShortcut = true },
  ref,
) {
  const inputRef = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => inputRef.current as HTMLInputElement);

  useEffect(() => {
    if (!globalShortcut) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing = target.closest('input, textarea, [contenteditable="true"]');
      if ((e.key === '/' && !typing) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [globalShortcut]);

  return (
    <div className={cx('relative flex items-center', className)}>
      <SearchIcon size={15} className="pointer-events-none absolute left-2.5 text-text-3" />
      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && value) {
            e.stopPropagation();
            onChange('');
          }
        }}
        placeholder={placeholder}
        aria-label="Search saved posts"
        className="h-9 w-full rounded-md border border-line bg-surface pl-8 pr-14 text-[13px] text-text outline-none transition-colors placeholder:text-text-3 hover:border-line-strong focus:border-line-strong [&::-webkit-search-cancel-button]:hidden"
      />
      <div className="absolute right-2 flex items-center">
        {value ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              onChange('');
              inputRef.current?.focus();
            }}
            className="rounded p-1 text-text-3 hover:bg-surface-2 hover:text-text"
          >
            <CloseIcon size={13} />
          </button>
        ) : (
          globalShortcut && <Kbd>/</Kbd>
        )}
      </div>
    </div>
  );
});
