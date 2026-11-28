import { memo } from 'react';
import type { Collection } from '../types/collection';
import type { SavedPost } from '../types/post';
import { formatCount, formatDate, formatRelative } from '../utils/date-format';
import { ContextMenu } from './ContextMenu';
import {
  CommentIcon,
  DocumentIcon,
  ExternalIcon,
  FolderIcon,
  HeartIcon,
  ImageIcon,
  LinkIcon,
  MoreIcon,
  NoteIcon,
  RepostIcon,
  VideoIcon,
} from './Icons';
import { StatusPill, nextStatus } from './StatusFilter';
import { buildPostMenu, type PostMenuHandlers } from './post-menu';
import { IconButton, cx } from './ui';

export interface PostCardProps extends PostMenuHandlers {
  post: SavedPost;
  collection: Collection | null;
  layout: 'list' | 'grid' | 'compact';
  selected?: boolean;
  onSelect: (post: SavedPost) => void;
}

function Metric({ icon, value, label }: { icon: React.ReactNode; value: number | null; label: string }) {
  const text = formatCount(value);
  if (text === null) return null;
  return (
    <span className="tabular inline-flex items-center gap-1" title={`${value?.toLocaleString()} ${label}`}>
      {icon}
      <span className="sr-only">{label}:</span>
      {text}
    </span>
  );
}

/** Body preview without repeating the (generated) title it starts with. */
export function previewText(text: string, title: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  const head = title.replace(/…$/, '').trim().toLowerCase();
  if (head.length >= 12 && flat.toLowerCase().startsWith(head)) {
    return flat.slice(head.length).replace(/^[\s.,:;!?…—–-]+/, '');
  }
  return flat;
}

const MEDIA_ICON = { image: ImageIcon, video: VideoIcon, document: DocumentIcon, link: LinkIcon } as const;
const MEDIA_LABEL = { image: 'Image', video: 'Video', document: 'Document', link: 'Link preview' } as const;

function PostCardImpl({ post, collection, layout, selected, onSelect, ...menu }: PostCardProps) {
  const { metadata: m, organization: o } = post;
  const compact = layout === 'compact';
  const preview = previewText(post.content.originalText, post.content.title);
  const MediaIcon = m.media.kind !== 'none' ? MEDIA_ICON[m.media.kind] : null;
  const hasMetrics = m.reactions !== null || m.comments !== null || m.reposts !== null;

  return (
    <article
      aria-labelledby={`t-${post.id}`}
      onClick={() => onSelect(post)}
      className={cx(
        'group relative cursor-pointer bg-surface transition-colors',
        layout === 'grid' ? 'flex flex-col rounded-lg border border-line p-4 hover:border-line-strong' : 'px-4 py-3.5 hover:bg-surface-2/60',
        compact && 'px-3.5 py-3',
        selected && (layout === 'grid' ? 'border-line-strong ring-1 ring-line-strong' : 'bg-surface-2 shadow-[inset_2px_0_0_var(--accent)]'),
      )}
    >
      {/* meta row */}
      <div className="flex items-center gap-1.5 text-[12px] text-text-3">
        <span className="min-w-0 truncate">
          {post.author.name ? (
            post.author.profileUrl ? (
              <a
                href={post.author.profileUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="font-medium text-text-2 hover:text-text hover:underline"
                title={`Open ${post.author.name}'s LinkedIn profile`}
              >
                {post.author.name}
              </a>
            ) : (
              <span className="font-medium text-text-2">{post.author.name}</span>
            )
          ) : (
            <span className="italic">Unknown author</span>
          )}
        </span>
        <span aria-hidden="true">·</span>
        <time dateTime={post.savedAt} title={`Saved ${formatDate(post.savedAt)}`} className="shrink-0">
          {formatRelative(post.savedAt)}
        </time>
        <div className="ml-auto flex shrink-0 items-center gap-0.5">
          <StatusPill status={o.status} onCycle={() => menu.actions.setStatus(post, nextStatus(o.status))} />
          <IconButton
            label="Open original post"
            size="sm"
            className={cx(!compact && 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100')}
            onClick={(e) => {
              e.stopPropagation();
              menu.actions.openOriginal(post);
            }}
          >
            <ExternalIcon size={14} />
          </IconButton>
          <ContextMenu
            label="Post actions"
            entries={buildPostMenu(post, menu)}
            trigger={(p) => (
              <IconButton {...p} label="More actions" size="sm">
                <MoreIcon size={15} />
              </IconButton>
            )}
          />
        </div>
      </div>

      {/* title + preview */}
      <h3 id={`t-${post.id}`} className={cx('mt-1 font-semibold leading-snug text-text', compact ? 'text-[13.5px]' : 'text-[14.5px]')}>
        <button
          type="button"
          className="line-clamp-2 text-left outline-none focus-visible:underline"
          onClick={(e) => {
            e.stopPropagation();
            onSelect(post);
          }}
        >
          {post.content.title}
        </button>
      </h3>
      {preview && (
        <p className={cx('mt-1 text-[13px] leading-relaxed text-text-2', compact || layout === 'list' ? 'line-clamp-2' : 'line-clamp-4')}>
          {preview}
        </p>
      )}

      {/* footer */}
      {(hasMetrics || collection || o.notes || MediaIcon) && (
        <div className={cx('mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12px] text-text-3', layout === 'grid' && 'mt-auto pt-3')}>
          <Metric icon={<HeartIcon size={13} />} value={m.reactions} label="reactions" />
          <Metric icon={<CommentIcon size={13} />} value={m.comments} label="comments" />
          <Metric icon={<RepostIcon size={13} />} value={m.reposts} label="reposts" />
          {MediaIcon && m.media.kind !== 'none' && (
            <span className="inline-flex items-center gap-1" title={MEDIA_LABEL[m.media.kind]}>
              <MediaIcon size={13} />
              {m.media.count > 1 && <span className="tabular">{m.media.count}</span>}
              <span className="sr-only">{MEDIA_LABEL[m.media.kind]}</span>
            </span>
          )}
          {o.notes && (
            <span className="inline-flex items-center gap-1" title="Has a personal note">
              <NoteIcon size={13} />
              <span className={compact ? 'sr-only' : ''}>Note</span>
            </span>
          )}
          {collection && (
            <span className="ml-auto inline-flex max-w-[50%] items-center gap-1 truncate rounded border border-line px-1.5 py-px text-[11.5px] text-text-2">
              <FolderIcon size={12} className="shrink-0" />
              <span className="truncate">{collection.name}</span>
            </span>
          )}
        </div>
      )}
    </article>
  );
}

export const PostCard = memo(PostCardImpl);
