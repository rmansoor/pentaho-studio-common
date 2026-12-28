/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { useQuery } from '@tanstack/react-query';
import { ArrowUp, ChevronRight, FileBarChart, FileSpreadsheet, FileText, Folder, FolderOpen, LayoutDashboard } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { ApiError } from '../lib/api';
import { homeFolder, listFolder, type RepoFile } from '../lib/repo';
import { useCanCreateContent } from '../lib/permissions';
import { Button, Modal, Spinner, cx, inputCls } from './ui';
import { commonTexts } from '../i18n/common';

const t = commonTexts;

const ICON: Record<string, React.ReactNode> = {
  xview: <FileBarChart size={16} aria-hidden className="text-accent" />,
  xtable: <FileSpreadsheet size={16} aria-hidden className="text-ok" />,
  xboard: <LayoutDashboard size={16} aria-hidden className="text-[#8e44ad]" />,
};

/** Characters a repository file name can't have. */
const BAD_NAME = /[\\/:*?"<>|]/;

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  mode: 'open' | 'save';
  /** extensions (without dot) to show; empty = everything */
  extensions: string[];
  title: string;
  initialPath?: string; // folder or file
  defaultName?: string;
  /**
   * The chosen path. May return a promise: the dialog waits and closes when it resolves; when it fails (the server
   * refused the folder, say), it stays open with the reason and the name kept.
   */
  onChoose: (path: string) => void | Promise<unknown>;
  /** Open mode: also offer the current folder itself (e.g. "Import this folder"). */
  folderLabel?: string;
  /** Open mode: the confirm button's label (default "Open"). */
  openLabel?: string;
}

const parentOf = (p: string) => p.substring(0, p.lastIndexOf('/')) || '/';

/**
 * The file dialog every Studio tool shares (CWBA-830): a breadcrumb ("Home / admin") and a folder tree as in the
 * console, the files of the open folder, and in Save mode a name field. Saving needs the Create Content permission
 * (CWBA-783); a folder the user may not write to is refused by the server, and the dialog says so in plain words.
 */
export function FileDialog({ open, onOpenChange, mode, extensions, title, initialPath, defaultName, onChoose, folderLabel, openLabel }: Props) {
  const [folder, setFolder] = useState<string | null>(null);
  const [home, setHome] = useState<string | null>(null);
  const [name, setName] = useState(defaultName ?? '');
  const [selected, setSelected] = useState<string | null>(null);
  const [replacing, setReplacing] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mayCreate = useCanCreateContent();
  const nameId = useId();
  const problemId = useId();

  useEffect(() => {
    if (!open) return;
    setName(defaultName ?? '');
    setSelected(null);
    setReplacing(null);
    setProblem(null);
    void homeFolder().then(setHome);
    if (initialPath) {
      const isFile = /\.[a-z0-9]+$/i.test(initialPath);
      setFolder(isFile ? parentOf(initialPath) : initialPath);
    } else homeFolder().then(setFolder);
  }, [open, initialPath, defaultName]);

  const list = useQuery({
    queryKey: ['folder', folder],
    queryFn: () => listFolder(folder!),
    enabled: open && !!folder,
  });

  const visible = (list.data ?? []).filter(
    (f) => f.folder || extensions.length === 0 || extensions.some((e) => f.name.toLowerCase().endsWith('.' + e)),
  );
  const ext = extensions[0];
  const trimmed = name.trim();
  const badName = BAD_NAME.test(trimmed);
  const fullSavePath = () => {
    let n = trimmed;
    if (!n || badName) return null;
    if (ext && !n.toLowerCase().endsWith('.' + ext)) n += '.' + ext;
    return `${folder === '/' ? '' : folder}/${n}`;
  };
  const exploreOnly = mode === 'save' && mayCreate === false;
  const up = () => folder && folder !== '/' && setFolder(parentOf(folder));
  const go = (path: string) => {
    setFolder(path);
    setSelected(null);
    setReplacing(null);
    setProblem(null);
  };

  const finish = async (path: string) => {
    setBusy(true);
    setProblem(null);
    try {
      await onChoose(path);
      onOpenChange(false);
    } catch (e) {
      const reason = e instanceof ApiError && e.status === 403 ? t('fileDialog.noWrite') : e instanceof Error ? e.message : String(e);
      setProblem(t('fileDialog.cantSave', { reason }));
      setReplacing(null);
    } finally {
      setBusy(false);
    }
  };
  const save = () => {
    const path = fullSavePath();
    if (!path || exploreOnly || busy) return;
    const file = path.split('/').pop()!;
    // the same name in this folder: ask first, unless that file is the one being saved again
    const there = (list.data ?? []).find((f) => !f.folder && f.name.toLowerCase() === file.toLowerCase());
    if (there && there.path !== initialPath && replacing !== path) {
      setReplacing(path);
      return;
    }
    void finish(path);
  };
  const choose = (f: RepoFile) => {
    if (f.folder) go(f.path);
    else if (mode === 'open') void finish(f.path);
    else setName(f.name);
  };

  const footer =
    mode === 'save' ? (
      <>
        <Button onClick={() => onOpenChange(false)}>{t('fileDialog.cancel')}</Button>
        <Button
          variant="primary"
          disabled={!fullSavePath() || exploreOnly || busy}
          title={exploreOnly ? t('header.saveNeedsCreate') : undefined}
          onClick={save}
        >
          {t('fileDialog.save')}
        </Button>
      </>
    ) : (
      <>
        <Button onClick={() => onOpenChange(false)}>{t('fileDialog.cancel')}</Button>
        {folderLabel && (
          <Button disabled={!folder || folder === '/'} onClick={() => folder && void finish(folder)}>
            {folderLabel}
          </Button>
        )}
        <Button variant="primary" disabled={!selected || busy} onClick={() => selected && void finish(selected)}>
          {openLabel ?? t('fileDialog.open')}
        </Button>
      </>
    );

  return (
    <Modal open={open} onOpenChange={onOpenChange} title={title} width={780} footer={footer}>
      <div className="mb-2 flex items-center gap-2">
        <Button size="sm" variant="ghost" onClick={up} disabled={!folder || folder === '/'} aria-label={t('fileDialog.up')} title={t('fileDialog.up')}>
          <ArrowUp size={14} aria-hidden />
        </Button>
        <Breadcrumb folder={folder} onGo={go} />
      </div>
      <div className="grid h-72 grid-cols-[220px_minmax(0,1fr)] gap-2">
        <nav aria-label={t('fileDialog.folders')} className="overflow-auto rounded-md border border-line py-1">
          <ul role="tree" aria-label={t('fileDialog.folders')} className="text-sm">
            {home && <TreeNode path={home} label={t('fileDialog.home')} current={folder} onGo={go} open={open} />}
            <TreeNode path="/public" label={t('fileDialog.public')} current={folder} onGo={go} open={open} />
          </ul>
        </nav>
        <div className="overflow-auto rounded-md border border-line" role="listbox" aria-label={t('fileDialog.files')}>
          {list.isLoading && (
            <div className="p-3">
              <Spinner label={t('fileDialog.loading')} />
            </div>
          )}
          {list.error && <div className="p-3 text-sm text-danger">{(list.error as Error).message}</div>}
          {visible.map((f) => {
            const e = f.name.split('.').pop() ?? '';
            return (
              <div
                key={f.path}
                role="option"
                aria-selected={selected === f.path}
                tabIndex={0}
                className={cx('flex w-full cursor-pointer items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-sunken', selected === f.path && 'bg-accent-soft')}
                onClick={() => (f.folder ? choose(f) : mode === 'open' ? setSelected(f.path) : setName(f.name))}
                onDoubleClick={() => choose(f)}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter') {
                    ev.preventDefault();
                    if (f.folder || mode === 'save') choose(f);
                    else if (selected === f.path) void finish(f.path);
                    else setSelected(f.path);
                  }
                }}
              >
                {f.folder ? <Folder size={16} aria-hidden className="text-[#d4a017]" /> : ICON[e] ?? <FileText size={16} aria-hidden className="text-ink-faint" />}
                <span className="truncate">{f.title && !f.folder ? f.title : f.name}</span>
                {!f.folder && f.title && f.title !== f.name && <span className="ml-auto text-xs text-ink-faint">{f.name}</span>}
              </div>
            );
          })}
          {list.data && visible.length === 0 && <div className="p-3 text-sm text-ink-faint">{t('fileDialog.empty')}</div>}
        </div>
      </div>
      {mode === 'save' && (
        <div className="mt-3">
          <label htmlFor={nameId} className="mb-1 block text-sm font-medium text-ink-soft">
            {t('fileDialog.fileName')}
          </label>
          <input
            id={nameId}
            autoFocus
            className={inputCls}
            value={name}
            aria-invalid={badName || undefined}
            aria-describedby={badName || problem || exploreOnly ? problemId : undefined}
            onChange={(e) => {
              setName(e.target.value);
              setReplacing(null);
              setProblem(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                save();
              }
            }}
            placeholder={t('fileDialog.placeholder', { ext })}
          />
          <div id={problemId} aria-live="polite">
            {exploreOnly && <p className="mt-2 text-sm text-ink-soft">{t('header.saveNeedsCreate')}</p>}
            {badName && <p className="mt-2 text-sm text-danger">{t('fileDialog.badName')}</p>}
            {problem && (
              <p role="alert" className="mt-2 text-sm text-danger">
                {problem}
              </p>
            )}
          </div>
          {replacing && (
            <div role="alertdialog" aria-label={t('fileDialog.replaceTitle', { name: replacing.split('/').pop() })} className="mt-3 rounded-md border border-line bg-sunken p-3 text-sm">
              <p className="font-medium text-ink">{t('fileDialog.replaceTitle', { name: replacing.split('/').pop() })}</p>
              <p className="mt-0.5 text-ink-soft">{t('fileDialog.replaceBody')}</p>
              <div className="mt-2 flex justify-end gap-2">
                <Button size="sm" onClick={() => setReplacing(null)}>
                  {t('fileDialog.cancel')}
                </Button>
                <Button size="sm" variant="primary" disabled={busy} onClick={() => void finish(replacing)}>
                  {t('fileDialog.replace')}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

/** "Home / admin / Sales", each part a link back up, as the console writes folder paths. */
function Breadcrumb({ folder, onGo }: { folder: string | null; onGo: (path: string) => void }) {
  if (!folder) return null;
  const parts = folder.split('/').filter(Boolean);
  const label = (part: string, i: number) =>
    i === 0 && part === 'home' ? t('fileDialog.home') : i === 0 && part === 'public' ? t('fileDialog.public') : part;
  const crumbs = [{ path: '/', label: t('fileDialog.root') }, ...parts.map((p, i) => ({ path: '/' + parts.slice(0, i + 1).join('/'), label: label(p, i) }))];
  // your own home folder reads "Home / admin" rather than "All files / Home / admin"
  const shown = parts[0] === 'home' || parts[0] === 'public' ? crumbs.slice(1) : crumbs;
  return (
    <nav aria-label={t('fileDialog.crumbs')} className="min-w-0 flex-1">
      <ol className="flex min-w-0 items-center gap-1 text-sm">
        {shown.map((c, i) => (
          <li key={c.path} className="flex min-w-0 items-center gap-1">
            {i > 0 && <span aria-hidden className="text-ink-faint">/</span>}
            {i === shown.length - 1 ? (
              <span aria-current="location" className="truncate font-medium text-ink" title={c.path}>
                {c.label}
              </span>
            ) : (
              <button type="button" className="truncate text-accent hover:underline" onClick={() => onGo(c.path)}>
                {c.label}
              </button>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** A folder in the tree: its subfolders are read when it opens, as the signed-in user. */
function TreeNode({ path, label, current, onGo, open, level = 1 }: { path: string; label: string; current: string | null; onGo: (p: string) => void; open: boolean; level?: number }) {
  const inside = !!current && (current === path || current.startsWith(path + '/'));
  const [expanded, setExpanded] = useState(inside);
  useEffect(() => {
    if (inside) setExpanded(true);
  }, [inside]);
  const children = useQuery({ queryKey: ['folder', path], queryFn: () => listFolder(path), enabled: open && expanded });
  const folders = (children.data ?? []).filter((f) => f.folder);
  const here = current === path;
  return (
    <li role="treeitem" aria-expanded={expanded} aria-selected={here} aria-level={level}>
      <div className={cx('flex items-center gap-1 pr-2 hover:bg-sunken', here && 'bg-accent-soft font-medium')} style={{ paddingLeft: 4 + (level - 1) * 14 }}>
        <button type="button" aria-hidden="true" tabIndex={-1} className="rounded p-0.5 text-ink-soft" onClick={() => setExpanded(!expanded)}>
          <ChevronRight size={13} aria-hidden className={cx('transition-transform', expanded && 'rotate-90')} />
        </button>
        <button type="button" className="flex min-w-0 flex-1 items-center gap-1.5 py-1 text-left" onClick={() => { onGo(path); setExpanded(true); }}>
          {expanded ? <FolderOpen size={15} aria-hidden className="shrink-0 text-[#d4a017]" /> : <Folder size={15} aria-hidden className="shrink-0 text-[#d4a017]" />}
          <span className="truncate">{label}</span>
        </button>
      </div>
      {expanded && folders.length > 0 && (
        <ul role="group">
          {folders.map((f) => (
            <TreeNode key={f.path} path={f.path} label={f.title || f.name} current={current} onGo={onGo} open={open} level={level + 1} />
          ))}
        </ul>
      )}
    </li>
  );
}
