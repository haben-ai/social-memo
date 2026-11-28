import type { Collection } from '../types/collection';
import type { SavedPost } from '../types/post';
import { READING_STATUSES } from '../types/post';
import type { PostActions } from '../hooks/usePostActions';
import type { MenuEntry } from './ContextMenu';
import { ExternalIcon, NoteIcon, PencilIcon, PlusIcon, TrashIcon } from './Icons';
import { STATUS_LABEL } from './StatusFilter';

export interface PostMenuHandlers {
  actions: PostActions;
  collections: readonly Collection[];
  onEdit: (post: SavedPost, field: 'title' | 'notes') => void;
  onNewCollection: (post: SavedPost) => void;
}

/** Secondary actions shared by cards and the detail view. */
export function buildPostMenu(post: SavedPost, h: PostMenuHandlers): MenuEntry[] {
  const current = post.organization.collectionId;
  return [
    { kind: 'item', label: 'Open original post', icon: <ExternalIcon size={14} />, onSelect: () => h.actions.openOriginal(post) },
    { kind: 'item', label: 'Edit title', icon: <PencilIcon size={14} />, onSelect: () => h.onEdit(post, 'title') },
    {
      kind: 'item',
      label: post.organization.notes ? 'Edit note' : 'Add note',
      icon: <NoteIcon size={14} />,
      onSelect: () => h.onEdit(post, 'notes'),
    },
    { kind: 'separator' },
    { kind: 'label', label: 'Status' },
    ...READING_STATUSES.map<MenuEntry>((s) => ({
      kind: 'item',
      label: STATUS_LABEL[s],
      checked: post.organization.status === s,
      onSelect: () => h.actions.setStatus(post, s),
    })),
    { kind: 'separator' },
    { kind: 'label', label: 'Collection' },
    { kind: 'item', label: 'No collection', checked: current === null, onSelect: () => h.actions.setCollection(post, null) },
    ...h.collections.map<MenuEntry>((c) => ({
      kind: 'item',
      label: c.name,
      checked: current === c.id,
      onSelect: () => h.actions.setCollection(post, c.id, c.name),
    })),
    { kind: 'item', label: 'New collection…', icon: <PlusIcon size={14} />, onSelect: () => h.onNewCollection(post) },
    { kind: 'separator' },
    { kind: 'item', label: 'Remove from library', icon: <TrashIcon size={14} />, danger: true, onSelect: () => h.actions.remove(post) },
  ];
}

