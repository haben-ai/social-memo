import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CollectionSidebar, type DashboardView } from '../components/CollectionSidebar';
import { useCollectionDialogs } from '../components/CollectionDialogs';
import { EmptyState } from '../components/EmptyState';
import { CloseIcon, GridIcon, ListIcon, SearchIcon } from '../components/Icons';
import { PostCard } from '../components/PostCard';
import { PostDetail } from '../components/PostDetail';
import { SearchBar } from '../components/SearchBar';
import { SettingsView } from '../components/SettingsView';
import { SortSelect } from '../components/SortSelect';
import { STATUS_LABEL } from '../components/StatusFilter';
import { Button, IconButton, Spinner, cx } from '../components/ui';
import { useCollections, useLibraryCounts } from '../hooks/useCollections';
import { useFocusRequest } from '../hooks/useFocusRequest';
import { usePostActions } from '../hooks/usePostActions';
import { useSavedPosts } from '../hooks/useSavedPosts';
import { useSearch } from '../hooks/useSearch';
import { useSettings } from '../hooks/useSettings';
import { useTheme } from '../hooks/useTheme';
import type { LibraryFilter } from '../services/search-service';
import type { SavedPost, SortOrder } from '../types/post';

export function App() {
  const [settings, updateSettings, settingsLoaded] = useSettings();
  useTheme(settings.theme);
  const { posts, loading, error } = useSavedPosts();
  const collections = useCollections();
  const counts = useLibraryCounts(posts);
  const actions = usePostActions();

  const [view, setView] = useState<DashboardView>({ kind: 'all' });
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortOrder>('recent');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focusField, setFocusField] = useState<'title' | 'notes' | null>(null);
  const [navOpen, setNavOpen] = useState(false);
  const sortInit = useRef(false);

  useEffect(() => {
    if (settingsLoaded && !sortInit.current) {
      sortInit.current = true;
      setSort(settings.defaultSort);
    }
  }, [settingsLoaded, settings.defaultSort]);

  const dialogs = useCollectionDialogs((id) => {
    if (view.kind === 'collection' && view.id === id) setView({ kind: 'all' });
  });

  const filter: LibraryFilter = useMemo(
    () => ({
      query,
      status: view.kind === 'status' ? view.status : 'all',
      collectionId: view.kind === 'collection' ? view.id : view.kind === 'unassigned' ? 'none' : 'all',
    }),
    [query, view],
  );
  const visible = useSearch(posts, collections, filter, sort);
  const collectionById = useMemo(() => new Map(collections.map((c) => [c.id, c])), [collections]);
  const selected = selectedId ? posts.find((p) => p.id === selectedId) ?? null : null;

  // Close the detail if its post was deleted elsewhere.
  useEffect(() => {
    if (selectedId && !loading && !posts.some((p) => p.id === selectedId)) setSelectedId(null);
  }, [posts, selectedId, loading]);

  const onSelect = useCallback((post: SavedPost) => {
    setSelectedId(post.id);
    setFocusField(null);
  }, []);
  const onEdit = useCallback((post: SavedPost, field: 'title' | 'notes') => {
    setSelectedId(post.id);
    setFocusField(field);
  }, []);
  const { openCreate } = dialogs;
  const onNewCollection = useCallback(
    (post: SavedPost) => openCreate((c) => actions.setCollection(post, c.id, c.name)),
    [openCreate, actions],
  );
  useFocusRequest(
    useCallback((id: string) => {
      setView({ kind: 'all' });
      setSelectedId(id);
    }, []),
  );

  const title =
    view.kind === 'all'
      ? 'All posts'
      : view.kind === 'status'
        ? STATUS_LABEL[view.status]
        : view.kind === 'collection'
          ? (collectionById.get(view.id)?.name ?? 'Collection')
          : view.kind === 'unassigned'
            ? 'No collection'
            : 'Settings';

  const viewCount =
    view.kind === 'all'
      ? counts.all
      : view.kind === 'status'
        ? counts[view.status]
        : view.kind === 'collection'
          ? (counts.byCollection.get(view.id) ?? 0)
          : view.kind === 'unassigned'
            ? counts.unassigned
            : 0;

  const menuProps = useMemo(() => ({ actions, collections, onEdit, onNewCollection }), [actions, collections, onEdit, onNewCollection]);
  const layout = settings.viewMode;

  const changeView = (v: DashboardView) => {
    setView(v);
    setNavOpen(false);
    if (v.kind === 'settings') setSelectedId(null);
  };

  return (
    <div className="flex h-full bg-bg text-text">
      {/* sidebar */}
      <aside
        className={cx(
          'z-30 w-60 shrink-0 border-r border-line bg-bg',
          'fixed inset-y-0 left-0 transition-transform md:static md:translate-x-0',
          navOpen ? 'translate-x-0 shadow-float' : '-translate-x-full',
        )}
      >
        <CollectionSidebar
          view={view}
          onView={changeView}
          counts={counts}
          collections={collections}
          onCreateCollection={() => dialogs.openCreate()}
          onRenameCollection={dialogs.openRename}
          onDeleteCollection={(c) => dialogs.openDelete(c, counts.byCollection.get(c.id) ?? 0)}
        />
      </aside>
      {navOpen && <div className="fixed inset-0 z-20 bg-black/20 md:hidden" onClick={() => setNavOpen(false)} aria-hidden="true" />}

      {/* main */}
      <main className="flex min-w-0 flex-1 flex-col">
        <header className="shrink-0 border-b border-line bg-bg">
          <div className="flex h-14 items-center gap-3 px-4 sm:px-6">
            <IconButton label="Open navigation" className="md:hidden" onClick={() => setNavOpen(true)}>
              <ListIcon size={16} />
            </IconButton>
            <h1 className="min-w-0 truncate text-[17px] font-semibold">{title}</h1>
            {view.kind !== 'settings' && (
              <span className="tabular shrink-0 text-[13px] text-text-3">
                {query.trim() ? `${visible.length} of ${viewCount}` : viewCount} {viewCount === 1 ? 'post' : 'posts'}
              </span>
            )}
          </div>
          {view.kind !== 'settings' && (
            <div className="flex flex-wrap items-center gap-2 px-4 pb-3 sm:px-6">
              <SearchBar value={query} onChange={setQuery} className="min-w-[200px] flex-1 sm:max-w-md" />
              <SortSelect value={sort} onChange={setSort} posts={posts} />
              <div role="radiogroup" aria-label="Layout" className="ml-auto flex rounded-md border border-line bg-surface p-0.5">
                <IconButton label="List view" size="sm" active={layout === 'list'} role="radio" aria-checked={layout === 'list'} onClick={() => updateSettings({ viewMode: 'list' })}>
                  <ListIcon size={15} />
                </IconButton>
                <IconButton label="Grid view" size="sm" active={layout === 'grid'} role="radio" aria-checked={layout === 'grid'} onClick={() => updateSettings({ viewMode: 'grid' })}>
                  <GridIcon size={15} />
                </IconButton>
              </div>
            </div>
          )}
        </header>

        <div className="flex min-h-0 flex-1">
          <div className="scrollbar-thin min-w-0 flex-1 overflow-y-auto">
            {view.kind === 'settings' ? (
              <SettingsView settings={settings} update={updateSettings} postCount={counts.all} />
            ) : error ? (
              <EmptyState title="Library unavailable" body={error} />
            ) : loading ? (
              <div className="flex justify-center py-20">
                <Spinner />
              </div>
            ) : counts.all === 0 ? (
              <EmptyState
                title="Your library is empty"
                body={
                  <>
                    Browse your LinkedIn feed and click <strong className="font-semibold text-text">Keep</strong> under any post. It will appear here instantly.
                  </>
                }
                action={
                  <Button variant="primary" onClick={() => window.open('https://www.linkedin.com/feed/', '_blank', 'noopener')}>
                    Open LinkedIn feed
                  </Button>
                }
              />
            ) : visible.length === 0 ? (
              <EmptyState
                icon={<SearchIcon size={18} />}
                title={query ? 'No matching posts' : 'Nothing here yet'}
                body={query ? `Nothing in “${title}” matches “${query}”.` : 'Posts you move here will show up in this view.'}
                action={
                  query ? (
                    <Button onClick={() => setQuery('')}>
                      <CloseIcon size={14} /> Clear search
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className={cx('mx-auto w-full', layout === 'grid' ? 'grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-3 p-4 sm:p-6' : 'max-w-4xl py-3 sm:px-6')}>
                {layout === 'list' ? (
                  <div className="divide-y divide-line overflow-hidden border-y border-line bg-surface sm:rounded-lg sm:border">
                    {visible.map((p) => (
                      <PostCard
                        key={p.id}
                        post={p}
                        layout="list"
                        collection={p.organization.collectionId ? collectionById.get(p.organization.collectionId) ?? null : null}
                        selected={p.id === selectedId}
                        onSelect={onSelect}
                        {...menuProps}
                      />
                    ))}
                  </div>
                ) : (
                  visible.map((p) => (
                    <PostCard
                      key={p.id}
                      post={p}
                      layout="grid"
                      collection={p.organization.collectionId ? collectionById.get(p.organization.collectionId) ?? null : null}
                      selected={p.id === selectedId}
                      onSelect={onSelect}
                      {...menuProps}
                    />
                  ))
                )}
              </div>
            )}
          </div>

          {/* detail drawer */}
          {selected && view.kind !== 'settings' && (
            <>
              <div className="fixed inset-0 z-30 bg-black/20 lg:hidden" onClick={() => setSelectedId(null)} aria-hidden="true" />
              <aside className="fixed inset-y-0 right-0 z-40 w-[min(460px,100vw)] border-l border-line shadow-float lg:static lg:z-auto lg:w-[440px] lg:shrink-0 lg:shadow-none">
                <PostDetail
                  post={selected}
                  focusField={focusField}
                  onClose={() => setSelectedId(null)}
                  variant="drawer"
                  {...menuProps}
                />
              </aside>
            </>
          )}
        </div>
      </main>
      {dialogs.dialogs}
    </div>
  );
}
