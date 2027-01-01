/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { studioTitle } from '../lib/brand';
import { onLanguageChange } from '../lib/i18n';
import { CalendarClock, FileBarChart, FilePlus2, FileSpreadsheet, FolderOpen, LayoutDashboard, Pencil, Save, SaveAll, Eye } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { studioUrl } from '../lib/route';
import { PRODUCT, type FileKind } from '../lib/types';
import { Button, Divider, IconButton, Menu, cx, type MenuItem } from './ui';
import { commonTexts as t } from '../i18n/common';
import { useCanCreateContent } from '../lib/permissions';

export const KIND_META: Record<FileKind, { readonly label: string; icon: ReactNode }> = {
  analysis: { get label() { return t('kind.analysis'); }, icon: <FileBarChart size={18} className="text-accent" /> },
  report: { get label() { return t('kind.report'); }, icon: <FileSpreadsheet size={18} className="text-ok" /> },
  dashboard: { get label() { return t('kind.dashboard'); }, icon: <LayoutDashboard size={18} className="text-[#7c4dce]" /> },
};

export function AppHeader({
  kind,
  title,
  onTitle,
  path,
  dirty,
  mode,
  onMode,
  onOpen,
  onSave,
  onSaveAs,
  onSchedule,
  newItems,
  children,
  right,
}: {
  kind: FileKind;
  title: string;
  onTitle?: (t: string) => void;
  path: string | null;
  dirty: boolean;
  mode: 'edit' | 'view';
  onMode?: (m: 'edit' | 'view') => void;
  onOpen: () => void;
  onSave: () => void;
  onSaveAs: () => void;
  onSchedule?: () => void;
  /** Extra entries under New (e.g. importing Interactive Reports). */
  newItems?: MenuItem[];
  children?: ReactNode;
  right?: ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  // Without Create Content the tool is for exploring: Save and Save as stay in place, off, with the reason (CWBA-783).
  const exploreOnly = useCanCreateContent() === false;
  const [draft, setDraft] = useState(title);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => setDraft(title), [title]);
  useEffect(() => {
    if (editing) input.current?.select();
  }, [editing]);
  const commit = () => {
    setEditing(false);
    if (draft.trim() && draft.trim() !== title) onTitle?.(draft.trim());
    else setDraft(title);
  };
  // CWBA-1491: {document} · {module} · {product}, redrawn when the brand's name arrives
  useEffect(() => {
    const set = () => {
      document.title = studioTitle(PRODUCT[kind], title, dirty);
    };
    return onLanguageChange(set);
  }, [title, dirty, kind]);

  return (
    // on a phone (CWBA-149) only the title, the page's own buttons and View/Edit stay; New, Open, Save as and Schedule
    // are desktop tasks
    <header className="no-print flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surface px-3 max-sm:gap-1 max-sm:px-2">
      <div className="flex min-w-0 items-center gap-2 max-sm:flex-1">
        {KIND_META[kind].icon}
        <div className="min-w-0">
          {editing && onTitle ? (
            <input
              ref={input}
              className="h-7 w-72 rounded border border-accent bg-surface px-1.5 text-[15px] font-semibold text-ink outline-none"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commit}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commit();
                if (e.key === 'Escape') {
                  setDraft(title);
                  setEditing(false);
                }
              }}
              aria-label={t('header.title')}
            />
          ) : (
            <button
              className={cx('block max-w-[28rem] truncate text-left text-[15px] font-semibold text-ink', onTitle && mode === 'edit' && 'hover:text-accent')}
              onClick={() => onTitle && mode === 'edit' && setEditing(true)}
              title={onTitle && mode === 'edit' ? t('header.rename') : title}
            >
              {title}
              {dirty && <span className="ml-1.5 text-accent" title={t('header.unsavedChanges')}>•</span>}
            </button>
          )}
          <div className="truncate text-xs text-ink-faint max-sm:hidden">{path ?? t(`header.unsaved.${kind}`)}</div>
        </div>
      </div>
      <span className="contents max-sm:hidden">
      <Divider vertical />
      <Menu
        items={[
          ...(Object.keys(KIND_META) as FileKind[]).map((k) => ({
            label: t(`header.newKind.${k}`),
            icon: KIND_META[k].icon,
            onSelect: () => window.location.assign(studioUrl(k)),
          })),
          ...(newItems?.length ? [{ separator: true }, ...newItems] : []),
        ]}
        trigger={
          <Button size="sm" variant="ghost" title={t('header.new')} aria-label={t('header.new')}>
            <FilePlus2 size={16} aria-hidden="true" /> <span className="max-lg:sr-only" aria-hidden="true">{t('header.new')}</span>
          </Button>
        }
      />
      <Button size="sm" variant="ghost" title={t('header.open')} aria-label={t('header.open')} onClick={onOpen}>
        <FolderOpen size={16} aria-hidden="true" /> <span className="max-lg:sr-only" aria-hidden="true">{t('header.open')}</span>
      </Button>
      </span>
      {mode === 'edit' && (
        <>
          <Button
            size="sm"
            variant="ghost"
            title={exploreOnly ? `${t('header.save')}: ${t('header.saveNeedsCreate')}` : t('header.save')}
            aria-label={exploreOnly ? `${t('header.save')}: ${t('header.saveNeedsCreate')}` : t('header.save')}
            aria-disabled={exploreOnly || undefined}
            className={exploreOnly ? 'cursor-not-allowed opacity-35 hover:bg-transparent hover:text-ink-soft' : undefined}
            onClick={exploreOnly ? undefined : onSave}
          >
            <Save size={16} aria-hidden="true" /> <span className="max-lg:sr-only" aria-hidden="true">{t('header.saveShort')}</span>
          </Button>
          <span className="contents max-sm:hidden">
            <IconButton
              label={exploreOnly ? `${t('header.saveAs')}: ${t('header.saveNeedsCreate')}` : t('header.saveAs')}
              aria-disabled={exploreOnly || undefined}
              className={exploreOnly ? 'cursor-not-allowed opacity-35 hover:bg-transparent hover:text-ink-soft' : undefined}
              onClick={exploreOnly ? undefined : onSaveAs}
            >
              <SaveAll size={17} />
            </IconButton>
            {exploreOnly && (
              <span className="ml-1 whitespace-nowrap rounded-full bg-sunken px-2 py-0.5 text-xs font-medium text-ink-soft max-lg:hidden" title={t('header.saveNeedsCreate')}>
                {t('header.exploreOnly')}
              </span>
            )}
          </span>
        </>
      )}
      {children}
      <div className="ml-auto flex shrink-0 items-center gap-1">
        {onSchedule && (
          <span className="contents max-sm:hidden">
            <IconButton label={t('header.schedule')} onClick={onSchedule}>
              <CalendarClock size={17} />
            </IconButton>
          </span>
        )}
        {right}
        {onMode && (
          <div className="ml-2 flex rounded-lg bg-sunken p-0.5 max-sm:ml-0">
            <button className={cx('flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium', mode === 'view' ? 'bg-surface text-ink shadow-sm' : 'text-ink-soft')} onClick={() => onMode('view')}>
              <Eye size={13} /> <span className="max-sm:sr-only">{t('header.view')}</span>
            </button>
            <button className={cx('flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium', mode === 'edit' ? 'bg-surface text-ink shadow-sm' : 'text-ink-soft')} onClick={() => onMode('edit')}>
              <Pencil size={13} /> <span className="max-sm:sr-only">{t('header.edit')}</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
