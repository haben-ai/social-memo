import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCollectionDialogs } from '../components/CollectionDialogs';
import { EmptyState } from '../components/EmptyState';
import { BookmarkIcon, CloseIcon, LibraryIcon, SearchIcon } from '../components/Icons';
import { PostCard } from '../components/PostCard';
import { PostDetail } from '../components/PostDetail';
import { SearchBar } from '../components/SearchBar';
import { StatusFilter } from '../components/StatusFilter';
import { Button, IconButton, Spinner } from '../components/ui';
import { useCollections, useLibraryCounts } from '../hooks/useCollections';
import { useFocusRequest } from '../hooks/useFocusRequest';
import { usePostActions } from '../hooks/usePostActions';
import { useSavedPosts } from '../hooks/useSavedPosts';
import { useSearch } from '../hooks/useSearch';
import { useSettings } from '../hooks/useSettings';
import { useTheme } from '../hooks/useTheme';
import type { LibraryFilter } from '../services/search-service';
import type { ReadingStatus, SavedPost } from '../types/post';

function openDashboard(postId?: string) {
  const url = chrome.runtime.getURL(`dashboard.html${postId ? `#post=${encodeURIComponent(postId)}` : ''}`);
  void chrome.tabs.create({ url });
}

export function App() {
  const [settings] = useSettings();
  useTheme(settings.theme);
  const { posts, loading, error } = useSavedPosts();
  const collections = useCollections();
  const counts = useLibraryCounts(posts);
  const actions = usePostActions();
  const dialogs = useCollectionDialogs();

  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<ReadingStatus | 'all'>('all');
  const [collectionId, setCollectionId] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focusField, setFocusField] = useState<'title' | 'notes' | null>(null);
  const listScroll = useRef<HTMLDivElement>(null);
  const savedScroll = useRef(0);

  const filter: LibraryFilter = useMemo(() => ({ query, status, collectionId }), [query, status, collectionId]);
  const visible = useSearch(posts, collections, filter, settings.defaultSort);
  const collectionById = useMemo(() => new Map(collections.map((c) => [c.id, c])), [collections]);
  const selected = selectedId ? posts.find((p) => p.id === selectedId) ?? null : null;

  useEffect(() => {
    if (collectionId !== 'all' && collectionId !== 'none' && !collectionById.has(collectionId) && collections.length) setCollectionId('all');
  }, [collectionById, collectionId, collections.length]);

  useEffect(() => {
    if (selectedId && !loading && !posts.some((p) => p.id === selectedId)) setSelectedId(null);
  }, [posts, selectedId, loading]);

  // Restore list scroll position when coming back from the detail view.
  useEffect(() => {
    if (!selectedId && listScroll.current) listScroll.current.scrollTop = savedScroll.current;
  }, [selectedId]);

  const select = useCallback((post: SavedPost, field: 'title' | 'notes' | null = null) => {
    savedScroll.current = listScroll.current?.scrollTop ?? 0;
    setSelectedId(post.id);
    setFocusField(field);
  }, []);
  const onSelect = useCallback((p: SavedPost) => select(p), [select]);
  const onEdit = useCallback((p: SavedPost, f: 'title' | 'notes') => select(p, f), [select]);
  const { openCreate } = dialogs;
  const onNewCollection = useCallback((post: SavedPost) => openCreate((c) => actions.setCollection(post, c.id, c.name)), [openCreate, actions]);
  const menuProps = useMemo(() => ({ actions, collections, onEdit, onNewCollection }), [actions, collections, onEdit, onNewCollection]);

  useFocusRequest(
    useCallback((id: string) => {
      setQuery('');
      setStatus('all');
      setCollectionId('all');
      setSelectedId(id);
    }, []),
  );

  const filtersActive = query || status !== 'all' || collectionId !== 'all';

  return (
    <div className="flex h-full flex-col bg-bg text-text">
      {selected ? (
        <PostDetail post={selected} focusField={focusField} onClose={() => setSelectedId(null)} variant="panel" {...menuProps} />
      ) : (
        <>
          <header className="shrink-0 space-y-2.5 border-b border-line px-3 pb-3 pt-3">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-text text-bg">
                <BookmarkIcon size={13} strokeWidth={2} />
              </span>
              <span className="text-[14px] font-semibold tracking-[0.14em]">KEEP</span>
              <span className="tabular text-[12px] text-text-3">{counts.all}</span>
              <Button size="sm" variant="ghost" className="ml-auto" onClick={() => openDashboard()} title="Open the full library in a tab">
                <LibraryIcon size={14} />
                Open library
              </Button>
            </div>
            <SearchBar value={query} onChange={setQuery} placeholder="Search your library…" />
            <StatusFilter value={status} onChange={setStatus} counts={{ all: counts.all, unread: counts.unread, reading: counts.reading, read: counts.read }} />
            <label className="block">
              <span className="sr-only">Collection</span>
              <select
                value={collectionId}
                onChange={(e) => {
                  if (e.target.value === '__new__') dialogs.openCreate((c) => setCollectionId(c.id));
                  else setCollectionId(e.target.value);
                }}
                className="h-8 w-full rounded-md border border-line bg-surface px-2 text-[12.5px] text-text outline-none hover:border-line-strong"
              >
                <option value="all">All collections</option>
                {collections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({counts.byCollection.get(c.id) ?? 0})
                  </option>
                ))}
                <option value="none">No collection ({counts.unassigned})</option>
                <option value="__new__">+ New collection…</option>
              </select>
            </label>
          </header>

          <div ref={listScroll} className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
            {error ? (
              <EmptyState title="Library unavailable" body={error} />
            ) : loading ? (
              <div className="flex justify-center py-16">
                <Spinner />
              </div>
            ) : counts.all === 0 ? (
              <EmptyState
                title="Nothing kept yet"
                body={
                  <>
                    On LinkedIn, click <strong className="font-semibold text-text">Keep</strong> under any post in your feed. Saved posts appear here instantly.
                  </>
                }
                action={
                  <Button variant="primary" size="sm" onClick={() => void chrome.tabs.create({ url: 'https://www.linkedin.com/feed/' })}>
                    Open LinkedIn feed
                  </Button>
                }
              />
            ) : visible.length === 0 ? (
              <EmptyState
                icon={<SearchIcon size={18} />}
                title="No matching posts"
                body="Try a different search or filter."
                action={
                  filtersActive ? (
                    <Button
                      size="sm"
                      onClick={() => {
                        setQuery('');
                        setStatus('all');
                        setCollectionId('all');
                      }}
                    >
                      <CloseIcon size={13} /> Clear filters
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="divide-y divide-line border-b border-line bg-surface">
                {visible.map((p) => (
                  <PostCard
                    key={p.id}
                    post={p}
                    layout="compact"
                    collection={p.organization.collectionId ? collectionById.get(p.organization.collectionId) ?? null : null}
                    onSelect={onSelect}
                    {...menuProps}
                  />
                ))}
              </div>
            )}
          </div>
          {filtersActive && visible.length > 0 && (
            <div className="shrink-0 border-t border-line px-3 py-1.5 text-[11.5px] text-text-3">
              Showing {visible.length} of {counts.all}
              <IconButton
                label="Clear filters"
                size="sm"
                className="float-right -my-1 h-6 w-6"
                onClick={() => {
                  setQuery('');
                  setStatus('all');
                  setCollectionId('all');
                }}
              >
                <CloseIcon size={12} />
              </IconButton>
            </div>
          )}
        </>
      )}
      {dialogs.dialogs}
    </div>
  );
}
