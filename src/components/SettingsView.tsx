import { useEffect, useRef, useState, type ReactNode } from 'react';
import { postRepository } from '../database/post-repository';
import { backupFileName, exportLibrary, importBackup, parseBackupText, type ValidationResult } from '../services/backup-service';
import type { Settings, ThemePreference } from '../types/settings';
import type { SortOrder } from '../types/post';
import { ConfirmDialog } from './Dialog';
import { DownloadIcon, TrashIcon, UploadIcon } from './Icons';
import { SORT_LABEL } from './SortSelect';
import { useToast } from './Toast';
import { Button, cx } from './ui';

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="border-b border-line py-6 last:border-b-0">
      <h2 className="text-[14px] font-semibold text-text">{title}</h2>
      {description && <p className="mt-1 max-w-prose text-[13px] text-text-2">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Row({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:gap-6">
      <div className="sm:w-64">
        <div className="text-[13px] font-medium text-text">{label}</div>
        {hint && <div className="mt-0.5 text-[12px] leading-relaxed text-text-3">{hint}</div>}
      </div>
      <div className="flex-1">{children}</div>
    </div>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx('relative h-5 w-9 rounded-full transition-colors', checked ? 'bg-accent' : 'bg-surface-3 border border-line-strong')}
    >
      <span className={cx('absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full bg-surface shadow-soft transition-all', checked ? 'left-[18px]' : 'left-[2px]')} />
    </button>
  );
}

export function SettingsView({ settings, update, postCount }: { settings: Settings; update: (p: Partial<Settings>) => void; postCount: number }) {
  const toast = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const [pendingImport, setPendingImport] = useState<{ name: string; validation: ValidationResult } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [busy, setBusy] = useState(false);
  const [usage, setUsage] = useState<string | null>(null);

  useEffect(() => {
    navigator.storage
      ?.estimate?.()
      .then((e) => {
        if (e.usage !== undefined) setUsage(`${(e.usage / 1024 / 1024).toFixed(1)} MB used`);
      })
      .catch(() => undefined);
  }, [postCount]);

  const doExport = async () => {
    try {
      const backup = await exportLibrary();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = backupFileName();
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.show(`Exported ${backup.posts.length} posts`);
    } catch {
      toast.show('Export failed. Please try again.', { tone: 'error' });
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text().catch(() => null);
    if (fileInput.current) fileInput.current.value = '';
    if (text === null) {
      toast.show('That file couldn’t be read.', { tone: 'error' });
      return;
    }
    const validation = parseBackupText(text);
    if (!validation.ok) {
      toast.show(validation.errors[0] ?? 'That file isn’t a valid KEEP backup.', { tone: 'error' });
      return;
    }
    setPendingImport({ name: file.name, validation });
  };

  const doImport = async () => {
    if (!pendingImport) return;
    setBusy(true);
    try {
      const r = await importBackup(pendingImport.validation);
      const parts = [`Imported ${r.added} post${r.added === 1 ? '' : 's'}`];
      if (r.skippedDuplicates) parts.push(`${r.skippedDuplicates} already in your library`);
      if (r.invalidPosts) parts.push(`${r.invalidPosts} invalid skipped`);
      if (r.collectionsCreated) parts.push(`${r.collectionsCreated} new collection${r.collectionsCreated === 1 ? '' : 's'}`);
      toast.show(parts.join(' · '), { durationMs: 7000 });
    } catch {
      toast.show('Import failed. Your existing library was not changed.', { tone: 'error' });
    } finally {
      setBusy(false);
      setPendingImport(null);
    }
  };

  const doClear = async () => {
    setConfirmClear(false);
    try {
      const n = await postRepository.clearAll();
      toast.show(`Deleted ${n} saved post${n === 1 ? '' : 's'}`);
    } catch {
      toast.show('Couldn’t clear the library.', { tone: 'error' });
    }
  };

  const v = pendingImport?.validation;

  return (
    <div className="mx-auto w-full max-w-3xl px-6 pb-16 sm:px-10">
      <Section title="Appearance">
        <Row label="Theme">
          <div role="radiogroup" aria-label="Theme" className="inline-flex rounded-md border border-line bg-surface-2 p-0.5">
            {(['system', 'light', 'dark'] as ThemePreference[]).map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={settings.theme === t}
                onClick={() => update({ theme: t })}
                className={cx(
                  'h-7 rounded-[5px] px-3 text-[12.5px] font-medium capitalize',
                  settings.theme === t ? 'bg-surface text-text shadow-soft' : 'text-text-2 hover:text-text',
                )}
              >
                {t}
              </button>
            ))}
          </div>
        </Row>
        <Row label="Default sort">
          <select
            value={settings.defaultSort}
            onChange={(e) => update({ defaultSort: e.target.value as SortOrder })}
            className="h-8 rounded-md border border-line bg-surface px-2 text-[13px] text-text"
          >
            {(Object.keys(SORT_LABEL) as SortOrder[]).map((s) => (
              <option key={s} value={s}>
                {SORT_LABEL[s]}
              </option>
            ))}
          </select>
        </Row>
      </Section>

      <Section title="On LinkedIn">
        <Row label="Confirmation toasts" hint="A small message after saving a post.">
          <Toggle checked={settings.showToasts} onChange={(v) => update({ showToasts: v })} label="Show confirmation toasts" />
        </Row>
        <Row
          label="Capture post links"
          hint="LinkedIn’s current feed doesn’t put a post’s link in the page. When you click Keep, KEEP briefly opens that post’s own “…” menu (hidden) to read its embed link. Turn off to skip this; posts will then be saved without a link."
        >
          <Toggle checked={settings.captureLinkViaMenu} onChange={(v) => update({ captureLinkViaMenu: v })} label="Capture post links" />
        </Row>
      </Section>

      <Section
        title="Your data"
        description="Everything KEEP stores stays in this Chrome profile (IndexedDB). Nothing is sent to any server. Export a backup to move your library or keep a copy."
      >
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void doExport()} disabled={postCount === 0}>
            <DownloadIcon size={15} />
            Export JSON
          </Button>
          <Button onClick={() => fileInput.current?.click()}>
            <UploadIcon size={15} />
            Import backup…
          </Button>
          <input ref={fileInput} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
        </div>
        <p className="mt-3 text-[12px] text-text-3">
          {postCount} saved post{postCount === 1 ? '' : 's'}
          {usage ? ` · ${usage}` : ''}. Imports are merged: posts already in your library are skipped, never overwritten.
        </p>

        <div className="mt-6 rounded-lg border border-danger/30 bg-danger-soft/40 p-4">
          <div className="text-[13px] font-medium text-text">Delete all saved posts</div>
          <p className="mt-1 text-[12.5px] text-text-2">Removes every post, note and status. Collections are kept. This cannot be undone — export first if unsure.</p>
          <Button className="mt-3" variant="danger" size="sm" disabled={postCount === 0} onClick={() => setConfirmClear(true)}>
            <TrashIcon size={14} />
            Delete all posts…
          </Button>
        </div>
      </Section>

      <Section title="About">
        <p className="max-w-prose text-[13px] leading-relaxed text-text-2">
          KEEP reads only what is already visible to you in your LinkedIn feed, and only when you click Keep. It doesn’t use LinkedIn APIs, run in the background
          on LinkedIn, or collect analytics. Version {chrome.runtime.getManifest().version}.
        </p>
      </Section>

      <ConfirmDialog
        open={!!pendingImport}
        title="Import backup?"
        message={
          v?.backup && (
            <div className="space-y-1">
              <p>
                <span className="font-medium text-text">{pendingImport?.name}</span> contains {v.backup.posts.length} valid post
                {v.backup.posts.length === 1 ? '' : 's'} and {v.backup.collections.length} collection{v.backup.collections.length === 1 ? '' : 's'}.
              </p>
              {v.invalidPosts > 0 && <p>{v.invalidPosts} malformed entries will be skipped.</p>}
              <p>Posts you already have are skipped. Nothing in your library will be overwritten.</p>
            </div>
          )
        }
        confirmLabel={busy ? 'Importing…' : 'Import'}
        onCancel={() => setPendingImport(null)}
        onConfirm={() => void doImport()}
      />
      <ConfirmDialog
        open={confirmClear}
        title={`Delete all ${postCount} saved posts?`}
        message="Every saved post, note and reading status will be permanently removed from this browser. This cannot be undone."
        confirmLabel="Delete everything"
        danger
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => void doClear()}
      />
    </div>
  );
}
