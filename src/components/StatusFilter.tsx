import type { ReadingStatus } from '../types/post';
import { cx } from './ui';
import { CheckCircleIcon, CircleIcon, HalfCircleIcon } from './Icons';

export const STATUS_LABEL: Record<ReadingStatus, string> = { unread: 'Unread', reading: 'Reading', read: 'Read' };

export function StatusIcon({ status, size = 14 }: { status: ReadingStatus; size?: number }) {
  if (status === 'read') return <CheckCircleIcon size={size} className="text-status-read" />;
  if (status === 'reading') return <HalfCircleIcon size={size} className="text-status-reading" />;
  return <CircleIcon size={size} className="text-status-unread" />;
}

type Value = ReadingStatus | 'all';

interface StatusFilterProps {
  value: Value;
  onChange: (v: Value) => void;
  counts?: Partial<Record<Value, number>>;
}

/** Segmented control for the side panel (the dashboard uses the sidebar instead). */
export function StatusFilter({ value, onChange, counts }: StatusFilterProps) {
  const options: Value[] = ['all', 'unread', 'reading', 'read'];
  return (
    <div role="radiogroup" aria-label="Reading status" className="flex rounded-md border border-line bg-surface-2 p-0.5">
      {options.map((opt) => (
        <button
          key={opt}
          type="button"
          role="radio"
          aria-checked={value === opt}
          onClick={() => onChange(opt)}
          className={cx(
            'flex h-7 flex-1 items-center justify-center gap-1 rounded-[5px] text-[12px] font-medium transition-colors',
            value === opt ? 'bg-surface text-text shadow-soft' : 'text-text-2 hover:text-text',
          )}
        >
          {opt === 'all' ? 'All' : STATUS_LABEL[opt]}
          {counts?.[opt] !== undefined && <span className="tabular text-text-3">{counts[opt]}</span>}
        </button>
      ))}
    </div>
  );
}

/** Compact clickable status pill that cycles unread → reading → read. */
export function StatusPill({ status, onCycle }: { status: ReadingStatus; onCycle?: () => void }) {
  const content = (
    <>
      <StatusIcon status={status} size={12} />
      {STATUS_LABEL[status]}
    </>
  );
  const cls = 'inline-flex h-5 items-center gap-1 rounded-full px-1.5 text-[11px] font-medium text-text-2';
  if (!onCycle) return <span className={cls}>{content}</span>;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onCycle();
      }}
      title="Change reading status"
      aria-label={`Status: ${STATUS_LABEL[status]}. Click to change`}
      className={cx(cls, 'hover:bg-surface-2 hover:text-text')}
    >
      {content}
    </button>
  );
}

export function nextStatus(s: ReadingStatus): ReadingStatus {
  return s === 'unread' ? 'reading' : s === 'reading' ? 'read' : 'unread';
}
