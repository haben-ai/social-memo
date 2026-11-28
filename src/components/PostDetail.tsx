import { useEffect, useId, useRef, useState } from 'react';
import type { SavedPost } from '../types/post';
import { READING_STATUSES } from '../types/post';
import { generateTitle } from '../services/title-generator';
import { formatCount, formatDateTime } from '../utils/date-format';
import { ContextMenu } from './ContextMenu';
import { ArrowLeftIcon, CloseIcon, ExternalIcon, MoreIcon, PencilIcon, UserIcon } from './Icons';
import { STATUS_LABEL, StatusIcon } from './StatusFilter';
import { buildPostMenu, type PostMenuHandlers } from './post-menu';
import { Button, IconButton, cx } from './ui';

export interface PostDetailProps extends PostMenuHandlers {
  post: SavedPost;
  onClose: () => void;
  /** Field to focus when opened from "Edit title" / "Add note". */
  focusField?: 'title' | 'notes' | null;
  variant: 'panel' | 'drawer';
}

type SaveState = 'idle' | 'saving' | 'saved';

export function PostDetail({ post, onClose, focusField, variant, ...menu }: PostDetailProps) {
  const { collections } = menu;
  const { actions } = menu;
  const titleId = useId();
  const notesId = useId();

  // ---- title
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(post.content.title);
  const titleInput = useRef<HTMLTextAreaElement>(null);

  // ---- notes (local state, autosaved; only re-synced when switching posts)
  const [notes, setNotes] = useState(post.organization.notes);
  const [notesState, setNotesState] = useState<SaveState>('idle');
  const notesRef = useRef<HTMLTextAreaElement>(null);
  const pendingNotes = useRef<{ post: SavedPost; value: string } | null>(null);
  const notesTimer = useRef<number | undefined>(undefined);

  const flushNotes = () => {
    window.clearTimeout(notesTimer.current);
    const p = pendingNotes.current;
    if (!p) return;
    pendingNotes.current = null;
    setNotesState('saving');
    void actions.setNotes(p.post, p.value).then((ok) => setNotesState(ok ? 'saved' : 'idle'));
  };

  useEffect(() => {
    setNotes(post.organization.notes);
    setNotesState('idle');
    setEditingTitle(focusField === 'title');
    setTitleDraft(post.content.title);
    return () => flushNotes(); // save pending note when switching posts / closing
  }, [post.id]);

  useEffect(() => {
    if (!editingTitle) setTitleDraft(post.content.title);
  }, [post.content.title, editingTitle]);

  useEffect(() => {
    if (focusField === 'notes') notesRef.current?.focus();
    if (focusField === 'title') setEditingTitle(true);
  }, [focusField, post.id]);

  useEffect(() => {
    if (editingTitle) {
      titleInput.current?.focus();
      titleInput.current?.select();
    }
  }, [editingTitle]);

  const commitTitle = async () => {
    setEditingTitle(false);
    if (titleDraft.trim() === post.content.title) return;
    await actions.setTitle(post, titleDraft);
  };

  const onNotesChange = (value: string) => {
    setNotes(value);
    setNotesState('idle');
    pendingNotes.current = { post, value };
    window.clearTimeout(notesTimer.current);
    notesTimer.current = window.setTimeout(flushNotes, 600);
  };

  const m = post.metadata;
  const generated = generateTitle(post.content.originalText, post.author.name);
  const metrics: Array<[string, number | null]> = [
    ['Reactions', m.reactions],
    ['Comments', m.comments],
    ['Reposts', m.reposts],
  ];
  const anyMetric = metrics.some(([, v]) => v !== null);

  return (
    <section aria-labelledby={titleId} className="flex h-full min-h-0 flex-col bg-surface">
      {/* toolbar */}
      <div className="flex h-12 shrink-0 items-center gap-1 border-b border-line px-2">
        <IconButton label={variant === 'panel' ? 'Back to list' : 'Close details'} onClick={onClose}>
          {variant === 'panel' ? <ArrowLeftIcon size={16} /> : <CloseIcon size={16} />}
        </IconButton>
        <div className="ml-auto flex items-center gap-1">
          <Button size="sm" variant="ghost" onClick={() => actions.openOriginal(post)}>
            <ExternalIcon size={14} />
            Open on LinkedIn
          </Button>
          <ContextMenu
            label="Post actions"
            entries={buildPostMenu(post, menu)}
            trigger={(p) => (
              <IconButton {...p} label="More actions">
                <MoreIcon size={16} />
              </IconButton>
            )}
          />
        </div>
      </div>

      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
        <div className="px-5 pb-8 pt-5">
          {/* title */}
          {editingTitle ? (
            <div>
              <label htmlFor={`${titleId}-input`} className="sr-only">
                Title
              </label>
              <textarea
                id={`${titleId}-input`}
                ref={titleInput}
                value={titleDraft}
                maxLength={200}
                rows={2}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={() => void commitTitle()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void commitTitle();
                  } else if (e.key === 'Escape') {
                    e.stopPropagation();
                    setTitleDraft(post.content.title);
                    setEditingTitle(false);
                  }
                }}
                className="w-full resize-none rounded-md border border-line-strong bg-bg px-2.5 py-2 text-[17px] font-semibold leading-snug text-text outline-none"
              />
              <p className="mt-1 text-[11.5px] text-text-3">Enter to save · Esc to cancel · leave empty to restore the generated title</p>
            </div>
          ) : (
            <div className="group flex items-start gap-2">
              <h2 id={titleId} className="flex-1 text-[17px] font-semibold leading-snug text-text">
                {post.content.title}
              </h2>
              <IconButton label="Edit title" size="sm" onClick={() => setEditingTitle(true)} className="mt-0.5">
                <PencilIcon size={14} />
              </IconButton>
            </div>
          )}
          {post.content.titleEdited && !editingTitle && generated !== post.content.title && (
            <button
              type="button"
              className="mt-1 text-[11.5px] text-text-3 hover:text-text-2 hover:underline"
              onClick={() => void actions.setTitle(post, '')}
            >
              Restore generated title
            </button>
          )}

          {/* author */}
          <div className="mt-3 flex items-center gap-2 text-[13px] text-text-2">
            <UserIcon size={14} className="text-text-3" />
            {post.author.name ? (
              post.author.profileUrl ? (
                <a href={post.author.profileUrl} target="_blank" rel="noopener noreferrer" className="font-medium hover:text-text hover:underline">
                  {post.author.name}
                </a>
              ) : (
                <span className="font-medium">{post.author.name}</span>
              )
            ) : (
              <span className="italic text-text-3">Author not captured</span>
            )}
          </div>

          {/* organize */}
          <div className="mt-5 grid gap-3">
            <div>
              <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-text-3">Status</div>
              <div role="radiogroup" aria-label="Reading status" className="inline-flex rounded-md border border-line bg-surface-2 p-0.5">
                {READING_STATUSES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    role="radio"
                    aria-checked={post.organization.status === s}
                    onClick={() => actions.setStatus(post, s)}
                    className={cx(
                      'inline-flex h-7 items-center gap-1.5 rounded-[5px] px-2.5 text-[12.5px] font-medium',
                      post.organization.status === s ? 'bg-surface text-text shadow-soft' : 'text-text-2 hover:text-text',
                    )}
                  >
                    <StatusIcon status={s} size={12} />
                    {STATUS_LABEL[s]}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label htmlFor={`${titleId}-col`} className="mb-1.5 block text-[11px] font-medium uppercase tracking-wide text-text-3">
                Collection
              </label>
              <select
                id={`${titleId}-col`}
                value={post.organization.collectionId ?? ''}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === '__new__') menu.onNewCollection(post);
                  else actions.setCollection(post, v || null, collections.find((c) => c.id === v)?.name);
                }}
                className="h-8 w-full max-w-xs rounded-md border border-line bg-surface px-2 text-[13px] text-text outline-none hover:border-line-strong"
              >
                <option value="">No collection</option>
                {collections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
                <option value="__new__">+ New collection…</option>
              </select>
            </div>
          </div>

          {/* notes */}
          <div className="mt-5">
            <div className="mb-1.5 flex items-center">
              <label htmlFor={notesId} className="text-[11px] font-medium uppercase tracking-wide text-text-3">
                Personal note
              </label>
              <span className="ml-auto text-[11px] text-text-3" aria-live="polite">
                {notesState === 'saving' ? 'Saving…' : notesState === 'saved' ? 'Saved' : ''}
              </span>
            </div>
            <textarea
              id={notesId}
              ref={notesRef}
              value={notes}
              onChange={(e) => onNotesChange(e.target.value)}
              onBlur={flushNotes}
              rows={3}
              maxLength={10_000}
              placeholder="Why did you keep this? Ideas, follow-ups, context…"
              className="w-full resize-y rounded-md border border-line bg-bg px-3 py-2 text-[13px] leading-relaxed text-text outline-none placeholder:text-text-3 focus:border-line-strong"
            />
            <p className="mt-1 text-[11px] text-text-3">Stored only in this browser profile.</p>
          </div>

          {/* original */}
          <div className="mt-6 border-t border-line pt-5">
            <div className="mb-2 text-[11px] font-medium uppercase tracking-wide text-text-3">Original post</div>
            {post.content.originalText ? (
              <div className="whitespace-pre-wrap break-words text-[13.5px] leading-relaxed text-text">{post.content.originalText}</div>
            ) : (
              <p className="text-[13px] italic text-text-3">This post had no visible text (it may be an image, video or document).</p>
            )}
          </div>

          {/* metadata */}
          <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 border-t border-line pt-5 text-[12.5px]">
            {anyMetric ? (
              metrics.map(([label, v]) => (
                <div key={label} className="contents">
                  <dt className="text-text-3">{label}</dt>
                  <dd className="tabular text-text-2">{v === null ? '—' : formatCount(v)}</dd>
                </div>
              ))
            ) : (
              <>
                <dt className="text-text-3">Engagement</dt>
                <dd className="text-text-2">Not available for this post</dd>
              </>
            )}
            {anyMetric && m.metricsCapturedAt && (
              <>
                <dt className="text-text-3">Counted</dt>
                <dd className="text-text-2">{formatDateTime(m.metricsCapturedAt)}</dd>
              </>
            )}
            {m.publishedAt && (
              <>
                <dt className="text-text-3">Posted</dt>
                <dd className="text-text-2">{formatDateTime(m.publishedAt)}</dd>
              </>
            )}
            <dt className="text-text-3">Saved</dt>
            <dd className="text-text-2">{formatDateTime(post.savedAt)}</dd>
            <dt className="text-text-3">Link</dt>
            <dd className="min-w-0 truncate text-text-2">
              {m.postUrl ? (
                <a href={m.postUrl} target="_blank" rel="noopener noreferrer" className="hover:text-text hover:underline">
                  {m.postUrl.replace('https://www.linkedin.com', '')}
                </a>
              ) : (
                'Not captured'
              )}
            </dd>
          </dl>
          <p className="mt-4 text-[11.5px] leading-relaxed text-text-3">
            If the author deletes or restricts the original, LinkedIn will show it as unavailable — your saved copy stays here.
          </p>
        </div>
      </div>
    </section>
  );
}
