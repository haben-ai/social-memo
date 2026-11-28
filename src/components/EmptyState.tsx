import type { ReactNode } from 'react';
import { BookmarkIcon } from './Icons';

export function EmptyState({ title, body, action, icon }: { title: string; body?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-sm flex-col items-center px-6 py-16 text-center">
      <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-full border border-line text-text-3">
        {icon ?? <BookmarkIcon size={18} />}
      </div>
      <h3 className="text-[15px] font-semibold text-text">{title}</h3>
      {body && <div className="mt-1.5 text-[13px] leading-relaxed text-text-2">{body}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
