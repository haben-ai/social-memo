import type { SavedPost, SortOrder } from '../types/post';
import { isSortAvailable } from '../services/search-service';

export const SORT_LABEL: Record<SortOrder, string> = {
  recent: 'Recently saved',
  oldest: 'Oldest saved',
  reactions: 'Most reactions',
  comments: 'Most comments',
  title: 'Title A–Z',
};

/** Engagement sorts are disabled when no saved post has that metric. */
export function SortSelect({ value, onChange, posts }: { value: SortOrder; onChange: (s: SortOrder) => void; posts: readonly SavedPost[] }) {
  return (
    <label className="relative inline-flex items-center">
      <span className="sr-only">Sort posts</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as SortOrder)}
        className="h-9 appearance-none rounded-md border border-line bg-surface pl-3 pr-8 text-[13px] text-text outline-none hover:border-line-strong focus:border-line-strong"
      >
        {(Object.keys(SORT_LABEL) as SortOrder[]).map((s) => {
          const available = isSortAvailable(posts, s);
          return (
            <option key={s} value={s} disabled={!available}>
              {SORT_LABEL[s]}
              {!available ? ' (no data yet)' : ''}
            </option>
          );
        })}
      </select>
      <svg className="pointer-events-none absolute right-2.5 text-text-3" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="m6 9 6 6 6-6" />
      </svg>
    </label>
  );
}
