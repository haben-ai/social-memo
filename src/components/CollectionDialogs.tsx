import { useCallback, useState } from 'react';
import { CollectionError, collectionRepository } from '../database/collection-repository';
import type { Collection } from '../types/collection';
import { ConfirmDialog, PromptDialog } from './Dialog';
import { useToast } from './Toast';

type State =
  | { kind: 'none' }
  | { kind: 'create'; onCreated?: (c: Collection) => void }
  | { kind: 'rename'; collection: Collection }
  | { kind: 'delete'; collection: Collection; count: number };

/** Create / rename / delete collection dialogs, shared by side panel and dashboard. */
export function useCollectionDialogs(onDeleted?: (id: string) => void) {
  const [state, setState] = useState<State>({ kind: 'none' });
  const toast = useToast();
  const close = useCallback(() => setState({ kind: 'none' }), []);

  const openCreate = useCallback((onCreated?: (c: Collection) => void) => setState({ kind: 'create', onCreated }), []);
  const openRename = useCallback((collection: Collection) => setState({ kind: 'rename', collection }), []);
  const openDelete = useCallback((collection: Collection, count: number) => setState({ kind: 'delete', collection, count }), []);

  const errorText = (err: unknown) => (err instanceof CollectionError ? err.message : 'Something went wrong. Please try again.');

  const dialogs = (
    <>
      <PromptDialog
        open={state.kind === 'create'}
        title="New collection"
        label="Collection name"
        confirmLabel="Create"
        onCancel={close}
        onSubmit={async (name) => {
          try {
            const c = await collectionRepository.create(name);
            if (state.kind === 'create') state.onCreated?.(c);
            close();
            return null;
          } catch (err) {
            return errorText(err);
          }
        }}
      />
      <PromptDialog
        open={state.kind === 'rename'}
        title="Rename collection"
        label="Collection name"
        confirmLabel="Rename"
        initialValue={state.kind === 'rename' ? state.collection.name : ''}
        onCancel={close}
        onSubmit={async (name) => {
          if (state.kind !== 'rename') return null;
          try {
            await collectionRepository.rename(state.collection.id, name);
            close();
            return null;
          } catch (err) {
            return errorText(err);
          }
        }}
      />
      <ConfirmDialog
        open={state.kind === 'delete'}
        title={state.kind === 'delete' ? `Delete “${state.collection.name}”?` : ''}
        message={
          state.kind === 'delete' && state.count > 0
            ? `The ${state.count} post${state.count === 1 ? '' : 's'} in it will stay in your library, without a collection.`
            : 'This collection is empty.'
        }
        confirmLabel="Delete collection"
        danger
        onCancel={close}
        onConfirm={() => {
          if (state.kind !== 'delete') return;
          const { collection } = state;
          close();
          collectionRepository
            .delete(collection.id)
            .then(() => {
              onDeleted?.(collection.id);
              toast.show(`Deleted “${collection.name}”`);
            })
            .catch(() => toast.show('Couldn’t delete the collection.', { tone: 'error' }));
        }}
      />
    </>
  );

  return { openCreate, openRename, openDelete, dialogs };
}
