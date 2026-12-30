/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import * as Dialog from '@radix-ui/react-dialog';
import { useConsoleModal } from '../lib/consoleModal';
import * as DM from '@radix-ui/react-dropdown-menu';
import * as Popover from '@radix-ui/react-popover';
import { toast as helixToast, Toaster } from '@helix/ui';
import clsx from 'clsx';
import { Check, ChevronRight, X } from 'lucide-react';
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { isRefusal } from '../lib/api';
import { commonTexts } from '../i18n/common';
import { TooManyValues, isTooManyValues } from './TooManyValues';

export const cx = clsx;

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
  active?: boolean;
};
export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button(
  { variant = 'secondary', size = 'md', active, className, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition-colors disabled:pointer-events-none disabled:opacity-40',
        'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent',
        size === 'sm' ? 'h-7 px-2 text-xs' : 'h-8 px-3 text-sm',
        variant === 'primary' && 'bg-accent text-accent-ink hover:bg-accent-strong',
        variant === 'secondary' && 'border border-line bg-surface text-ink hover:bg-sunken',
        variant === 'ghost' && 'text-ink-soft hover:bg-sunken hover:text-ink',
        variant === 'danger' && 'bg-danger text-white hover:opacity-90',
        active && 'bg-accent-soft text-accent-strong',
        className,
      )}
      {...rest}
    />
  );
});

export const IconButton = forwardRef<HTMLButtonElement, BtnProps & { label: string }>(function IconButton(
  { label, className, active, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      aria-label={label}
      title={label}
      className={cx(
        'inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-soft transition-colors hover:bg-sunken hover:text-ink disabled:pointer-events-none disabled:opacity-35',
        active && 'bg-accent-soft text-accent-strong hover:bg-accent-soft',
        className,
      )}
      {...rest}
    />
  );
});

export function Divider({ vertical }: { vertical?: boolean }) {
  return <div className={vertical ? 'mx-1 h-5 w-px bg-line' : 'my-1 h-px w-full bg-line'} />;
}

// ---------- menus ----------
export interface MenuItem {
  label?: string;
  icon?: ReactNode;
  onSelect?: () => void;
  checked?: boolean;
  disabled?: boolean;
  danger?: boolean;
  separator?: boolean;
  children?: MenuItem[];
  hint?: string;
}

function renderItems(items: MenuItem[]) {
  return items.map((it, i) => {
    if (it.separator) return <DM.Separator key={i} className="my-1 h-px bg-line" />;
    const cls = cx(
      'flex cursor-default select-none items-center gap-2 rounded px-2 py-1.5 text-sm outline-none data-[disabled]:opacity-40 data-[highlighted]:bg-sunken',
      it.danger && 'text-danger',
    );
    if (it.children) {
      return (
        <DM.Sub key={i}>
          <DM.SubTrigger className={cls}>
            <span className="w-4">{it.icon}</span>
            <span className="flex-1">{it.label}</span>
            <ChevronRight size={14} />
          </DM.SubTrigger>
          <DM.Portal>
            <DM.SubContent className="menu-panel" sideOffset={4}>
              {renderItems(it.children)}
            </DM.SubContent>
          </DM.Portal>
        </DM.Sub>
      );
    }
    return (
      <DM.Item key={i} className={cls} disabled={it.disabled} onSelect={() => it.onSelect?.()}>
        <span className="flex w-4 justify-center">{it.checked ? <Check size={14} /> : it.icon}</span>
        <span className="flex-1">{it.label}</span>
        {it.hint && <span className="text-xs text-ink-faint">{it.hint}</span>}
      </DM.Item>
    );
  });
}

export function Menu({ trigger, items, align = 'start' }: { trigger: ReactNode; items: MenuItem[]; align?: 'start' | 'end' }) {
  return (
    <DM.Root modal={false}>
      <DM.Trigger asChild>{trigger}</DM.Trigger>
      <DM.Portal>
        <DM.Content className="menu-panel" align={align} sideOffset={4}>
          {renderItems(items)}
        </DM.Content>
      </DM.Portal>
    </DM.Root>
  );
}

/** Context menu opened at a point (used for right-click on cells / headers). */
export function PointMenu({
  at,
  items,
  onClose,
}: {
  at: { x: number; y: number } | null;
  items: MenuItem[];
  onClose: () => void;
}) {
  return (
    <DM.Root open={!!at} onOpenChange={(o) => !o && onClose()} modal={false}>
      {/* Only where the menu opens: hidden from assistive technology, which otherwise meets a span posing as a menu
          button (CWBA-750, axe aria-allowed-attr). The menu itself is announced when it opens. */}
      <DM.Trigger asChild>
        <span aria-hidden="true" style={{ position: 'fixed', left: at?.x ?? 0, top: at?.y ?? 0, width: 1, height: 1 }} />
      </DM.Trigger>
      <DM.Portal>
        <DM.Content className="menu-panel" align="start" sideOffset={2}>
          {renderItems(items)}
        </DM.Content>
      </DM.Portal>
    </DM.Root>
  );
}

// ---------- dialog ----------
export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  width = 520,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
}) {
  // CWBA-829: the Helix console dims and blocks its own chrome while this dialog is open.
  useConsoleModal(open);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[1px]" />
        <Dialog.Content
          className="fixed left-1/2 top-1/2 z-50 flex max-h-[85vh] -translate-x-1/2 -translate-y-1/2 flex-col rounded-xl border border-line bg-surface shadow-2xl"
          style={{ width: `min(${width}px, 94vw)` }}
        >
          <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
            <div>
              <Dialog.Title className="text-base font-semibold text-ink">{title}</Dialog.Title>
              {description ? (
                <Dialog.Description className="mt-0.5 text-sm text-ink-soft">{description}</Dialog.Description>
              ) : (
                <Dialog.Description className="sr-only">{title}</Dialog.Description>
              )}
            </div>
            <Dialog.Close asChild>
              <IconButton label={commonTexts('ui.close')}>
                <X size={16} />
              </IconButton>
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-auto px-5 py-4">{children}</div>
          {footer && <div className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** A panel under a button. `open`/`onOpenChange` let the content close it (a picker that closes on a choice); `className` sets its width. */
export function Pop({ trigger, children, align = 'start', open, onOpenChange, className = 'w-72', label }: {
  trigger: ReactNode; children: ReactNode; align?: 'start' | 'end'; open?: boolean; onOpenChange?: (open: boolean) => void; className?: string; label?: string;
}) {
  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger asChild>{trigger}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align={align} sideOffset={4} aria-label={label} className={cx('menu-panel z-50 p-3', className)}>
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

// ---------- form bits ----------
export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="mb-3 block">
      <span className="mb-1 block text-xs font-medium text-ink-soft">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-faint">{hint}</span>}
    </label>
  );
}

export const inputCls =
  'h-8 w-full rounded-md border border-line bg-surface px-2 text-sm text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/20';

export function Select<T extends string>({
  value,
  onChange,
  options,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; disabled?: boolean }[];
  className?: string;
}) {
  return (
    <select className={cx(inputCls, 'pr-6', className)} value={value} onChange={(e) => onChange(e.target.value as T)}>
      {options.map((o) => (
        <option key={o.value} value={o.value} disabled={o.disabled}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 py-1 text-sm text-ink">
      <input type="checkbox" className="h-4 w-4 accent-[var(--color-accent)]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

export function Empty({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 p-8 text-center">
      {icon && <div className="text-ink-faint">{icon}</div>}
      <div className="text-base font-medium text-ink">{title}</div>
      {children && <div className="max-w-md text-sm text-ink-soft">{children}</div>}
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 text-sm text-ink-soft">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-accent" />
      {label}
    </div>
  );
}

export function ErrorBox({ error }: { error: unknown }) {
  const msg = error instanceof Error ? error.message : String(error);
  const expired = (error as { status?: number })?.status === 401;
  if (expired) {
    const ctx = window.location.pathname.split(/\/(?:api|content|plugin)\//)[0] || '/pentaho';
    return (
      <div className="m-4 rounded-lg border border-line bg-surface p-4 text-sm text-ink">
        <div className="font-medium">{commonTexts('ui.sessionEnded')}</div>
        <p className="mt-1 text-ink-soft">{commonTexts('ui.signInAgain')}</p>
        <a className="mt-3 inline-flex h-8 items-center rounded-md bg-accent px-3 text-sm font-medium text-accent-ink" href={`${ctx}/Login`} target="_blank" rel="noreferrer">{commonTexts('ui.signIn')}</a>
      </div>
    );
  }
  // not a fault: the view asks for more than the server computes (CWBA-1226); callers that know the fields pass them
  if (isTooManyValues(error)) return <TooManyValues size={error.size} />;
  // not a fault: the server's sentence says what can't be opened and who can help (CWBA-472)
  if (isRefusal(error)) {
    return (
      <div role="alert" className="m-4 rounded-lg border border-line bg-surface p-4 text-sm text-ink">
        {msg}
      </div>
    );
  }
  return (
    <div className="m-4 rounded-lg border border-danger/30 bg-danger/5 p-3 text-sm text-danger">
      <div className="font-medium">{commonTexts('ui.wentWrong')}</div>
      <div className="mt-1 whitespace-pre-wrap break-words font-mono text-xs opacity-90">{msg}</div>
    </div>
  );
}

/** Notifications use the Helix console's toaster so they look the same everywhere. */
export function toast(text: string, tone: 'ok' | 'error' = 'ok') {
  helixToast(text, tone === 'error' ? { tone: 'danger' } : {});
}
export { Toaster };
