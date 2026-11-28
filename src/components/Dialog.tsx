import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button } from './ui';

interface DialogShellProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer: ReactNode;
}

/** Native <dialog> gives us focus trapping, Escape handling and inert background for free. */
function DialogShell({ open, onClose, title, children, footer }: DialogShellProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className="m-auto w-[min(420px,calc(100vw-32px))] rounded-xl border border-line bg-surface p-0 text-text shadow-float backdrop:bg-black/30"
    >
      {open && (
        <div className="p-5">
          <h2 id={titleId} className="text-[15px] font-semibold">
            {title}
          </h2>
          <div className="mt-2 text-[13px] text-text-2">{children}</div>
          <div className="mt-5 flex justify-end gap-2">{footer}</div>
        </div>
      )}
    </dialog>
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({ open, title, message, confirmLabel, danger, onConfirm, onCancel }: ConfirmDialogProps) {
  return (
    <DialogShell
      open={open}
      onClose={onCancel}
      title={title}
      footer={
        <>
          <Button onClick={onCancel}>Cancel</Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} autoFocus>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {message}
    </DialogShell>
  );
}

export interface PromptDialogProps {
  open: boolean;
  title: string;
  label: string;
  initialValue?: string;
  confirmLabel: string;
  maxLength?: number;
  /** Return an error message to keep the dialog open, or null on success. */
  onSubmit: (value: string) => Promise<string | null> | string | null;
  onCancel: () => void;
}

export function PromptDialog({ open, title, label, initialValue = '', confirmLabel, maxLength = 60, onSubmit, onCancel }: PromptDialogProps) {
  const [value, setValue] = useState(initialValue);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputId = useId();
  useEffect(() => {
    if (open) {
      setValue(initialValue);
      setError(null);
    }
  }, [open, initialValue]);

  const submit = async () => {
    setBusy(true);
    const err = await onSubmit(value);
    setBusy(false);
    setError(err);
  };

  return (
    <DialogShell
      open={open}
      onClose={onCancel}
      title={title}
      footer={
        <>
          <Button onClick={onCancel}>Cancel</Button>
          <Button variant="primary" disabled={busy || !value.trim()} onClick={() => void submit()}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim()) void submit();
        }}
      >
        <label htmlFor={inputId} className="sr-only">
          {label}
        </label>
        <input
          id={inputId}
          autoFocus
          value={value}
          maxLength={maxLength}
          placeholder={label}
          onChange={(e) => setValue(e.target.value)}
          className="mt-1 h-9 w-full rounded-md border border-line bg-bg px-3 text-sm text-text outline-none placeholder:text-text-3 focus:border-line-strong"
          aria-invalid={!!error}
          aria-describedby={error ? `${inputId}-err` : undefined}
        />
        {error && (
          <p id={`${inputId}-err`} className="mt-2 text-[12px] text-danger">
            {error}
          </p>
        )}
      </form>
    </DialogShell>
  );
}
