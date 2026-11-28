import type { ReactNode } from 'react';
import type { Collection } from '../types/collection';
import type { ReadingStatus } from '../types/post';
import type { LibraryCounts } from '../hooks/useCollections';
import { ContextMenu } from './ContextMenu';
import { BookmarkIcon, FolderIcon, InboxIcon, MoreIcon, PencilIcon, PlusIcon, SettingsIcon, TrashIcon } from './Icons';
import { StatusIcon } from './StatusFilter';
import { IconButton, cx } from './ui';

export type DashboardView =
  | { kind: 'all' }
  | { kind: 'status'; status: ReadingStatus }
  | { kind: 'collection'; id: string }
  | { kind: 'unassigned' }
  | { kind: 'settings' };

export function sameView(a: DashboardView, b: DashboardView): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'status' && b.kind === 'status') return a.status === b.status;
  if (a.kind === 'collection' && b.kind === 'collection') return a.id === b.id;
  return true;
}

interface SidebarProps {
  view: DashboardView;
  onView: (v: DashboardView) => void;
  counts: LibraryCounts;
  collections: readonly Collection[];
  onCreateCollection: () => void;
  onRenameCollection: (c: Collection) => void;
  onDeleteCollection: (c: Collection) => void;
}

function NavItem({
  active,
  onClick,
  icon,
  label,
  count,
  trailing,
}: {
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
  label: string;
  count?: number;
  trailing?: ReactNode;
}) {
  return (
    <li className="group relative">
      <button
        type="button"
        onClick={onClick}
        aria-current={active ? 'page' : undefined}
        className={cx(
          'flex h-8 w-full items-center gap-2.5 rounded-md pl-2.5 pr-2 text-left text-[13px] transition-colors',
          active ? 'bg-surface-3 font-medium text-text' : 'text-text-2 hover:bg-surface-2 hover:text-text',
        )}
      >
        <span className="flex w-4 justify-center text-text-3">{icon}</span>
        <span className="flex-1 truncate">{label}</span>
        {count !== undefined && <span className={cx('tabular text-[12px] text-text-3', !!trailing && 'group-hover:invisible group-focus-within:invisible')}>{count}</span>}
      </button>
      {trailing && (
        <div className="absolute right-1 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 has-[[aria-expanded=true]]:opacity-100">
          {trailing}
        </div>
      )}
    </li>
  );
}

export function CollectionSidebar({ view, onView, counts, collections, onCreateCollection, onRenameCollection, onDeleteCollection }: SidebarProps) {
  return (
    <nav aria-label="Library" className="flex h-full flex-col">
      <div className="flex h-14 shrink-0 items-center gap-2 px-4">
        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-text text-bg">
          <BookmarkIcon size={13} strokeWidth={2} />
        </span>
        <span className="text-[15px] font-semibold tracking-[0.14em] text-text">KEEP</span>
      </div>

      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        <ul className="space-y-px">
          <NavItem active={sameView(view, { kind: 'all' })} onClick={() => onView({ kind: 'all' })} icon={<InboxIcon size={15} />} label="All posts" count={counts.all} />
          {(['unread', 'reading', 'read'] as const).map((s) => (
            <NavItem
              key={s}
              active={sameView(view, { kind: 'status', status: s })}
              onClick={() => onView({ kind: 'status', status: s })}
              icon={<StatusIcon status={s} size={14} />}
              label={s === 'unread' ? 'Unread' : s === 'reading' ? 'Reading' : 'Read'}
              count={counts[s]}
            />
          ))}
        </ul>

        <div className="mb-1 mt-6 flex items-center pl-2.5 pr-1">
          <h2 className="flex-1 text-[11px] font-medium uppercase tracking-wide text-text-3">Collections</h2>
          <IconButton label="New collection" size="sm" onClick={onCreateCollection}>
            <PlusIcon size={14} />
          </IconButton>
        </div>
        <ul className="space-y-px">
          {collections.map((c) => (
            <NavItem
              key={c.id}
              active={sameView(view, { kind: 'collection', id: c.id })}
              onClick={() => onView({ kind: 'collection', id: c.id })}
              icon={<FolderIcon size={14} />}
              label={c.name}
              count={counts.byCollection.get(c.id) ?? 0}
              trailing={
                <ContextMenu
                  label={`${c.name} options`}
                  entries={[
                    { kind: 'item', label: 'Rename', icon: <PencilIcon size={14} />, onSelect: () => onRenameCollection(c) },
                    { kind: 'item', label: 'Delete', icon: <TrashIcon size={14} />, danger: true, onSelect: () => onDeleteCollection(c) },
                  ]}
                  trigger={(p) => (
                    <IconButton {...p} label={`${c.name} options`} size="sm" className="h-6 w-6">
                      <MoreIcon size={14} />
                    </IconButton>
                  )}
                />
              }
            />
          ))}
          <NavItem
            active={sameView(view, { kind: 'unassigned' })}
            onClick={() => onView({ kind: 'unassigned' })}
            icon={<span className="h-3.5 w-3.5 rounded-sm border border-dashed border-text-3" />}
            label="No collection"
            count={counts.unassigned}
          />
        </ul>
        {collections.length === 0 && (
          <button type="button" onClick={onCreateCollection} className="mt-1 px-2.5 text-[12px] text-text-3 hover:text-text-2 hover:underline">
            Create your first collection
          </button>
        )}
      </div>

      <div className="border-t border-line p-2">
        <ul>
          <NavItem active={view.kind === 'settings'} onClick={() => onView({ kind: 'settings' })} icon={<SettingsIcon size={15} />} label="Settings" />
        </ul>
      </div>
    </nav>
  );
}
