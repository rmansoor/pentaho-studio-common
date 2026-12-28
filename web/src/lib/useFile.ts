/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from '../components/ui';
import { useHistory } from './history';
import { readJsonFile, saveFile, setPageKind } from './repo';
import { setRouteToFile } from './route';
import { EXT, type AnySpec, type FileKind } from './types';
import { sharedTexts as tx } from '../i18n/shared';
import { onLanguageChange } from './i18n';
import { canCreateContent } from './permissions';
import { commonTexts } from '../i18n/common';

/** Why a document that was opened without its query can't be saved; in the user's language. */
// a live binding: a plugin that imports it reads the text in the current language
export let QUERY_HIDDEN = 'This report runs a query that isn’t shown to you, so you can’t save a copy here. Use Copy in Files instead.';
onLanguageChange(() => {
  QUERY_HIDDEN = tx('file.queryHidden');
});

/**
 * Document lifecycle shared by the three editors: load from the repository, undo/redo,
 * dirty tracking, Save / Save as, Ctrl+S and Ctrl+Z / Ctrl+Shift+Z, and leave-page warning.
 */
export function useFileDocument<T extends AnySpec>(
  kind: FileKind,
  initialPath: string | null,
  /** Upgrades an older file format to the current one as the file is opened. Throws for files it cannot read. */
  migrate?: (raw: unknown) => T,
) {
  setPageKind(kind);
  const doc = useHistory<T>(null);
  const [path, setPath] = useState<string | null>(initialPath);
  const [savedAt, setSavedAt] = useState(0);
  const [loadError, setLoadError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(!!initialPath);
  const [saveAsOpen, openSaveAs] = useState(false);
  const dirty = doc.dirtyCount !== savedAt;
  /** Editors register a function that adds derived data (e.g. the exec snapshot) to what is saved. */
  const prepareRef = useRef<((s: T) => T | Promise<T>) | null>(null);
  const setPrepare = useCallback((fn: ((s: T) => T | Promise<T>) | null) => {
    prepareRef.current = fn;
  }, []);
  /**
   * View mode (CWBA-860): exploring may change the document in the page, but nothing saves it, Ctrl+S included,
   * until the editor turns this off again (switching to Edit).
   */
  const readOnlyRef = useRef(false);
  const setReadOnly = useCallback((on: boolean) => {
    readOnlyRef.current = on;
  }, []);

  useEffect(() => {
    if (!initialPath) return;
    let alive = true;
    setLoading(true);
    readJsonFile<unknown>(initialPath)
      .then((raw) => {
        if (!alive) return;
        if ((raw as { kind?: unknown } | null)?.kind !== kind) throw new Error(tx(`file.notKind.${kind}`, { path: initialPath }));
        const spec = migrate ? migrate(raw) : (raw as T);
        doc.replace(spec);
        setSavedAt(0);
      })
      .catch((e) => alive && setLoadError(e))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPath, kind]);

  /** A document opened without its query (CWBA-448) can't be saved: the copy would have none. The server refuses it too. */
  const queryHidden = !!(doc.value as { queryHidden?: boolean } | null)?.queryHidden;
  const setSaveAsOpen = useCallback(
    (open: boolean) => {
      if (open && queryHidden) toast(QUERY_HIDDEN, 'error');
      else openSaveAs(open);
    },
    [queryHidden],
  );
  /** Writes the file; throws when the server refuses, so a Save dialog can keep the name and say why (CWBA-830). */
  const write = useCallback(
    async (target: string) => {
      if (!doc.value) return;
      if (queryHidden) {
        toast(QUERY_HIDDEN, 'error');
        return;
      }
      // First save of a document that still has its generated title: name it after the file.
      let value = doc.value;
      const base = target.split('/').pop()!.replace(/\.[^.]+$/, '');
      if (!path && /^(Untitled .+|.+ (analysis|report))$/.test(value.title) && value.title !== base) {
        value = { ...value, title: base };
        doc.set(value);
      }
      let toWrite = value;
      try {
        toWrite = prepareRef.current ? await prepareRef.current(value) : value;
      } catch {
        /* save without the snapshot rather than not at all */
      }
      await saveFile(target, JSON.stringify(toWrite, null, 2));
      setPath(target);
      setSavedAt(value === doc.value ? doc.dirtyCount : doc.dirtyCount + 1);
      setRouteToFile(target, 'edit');
      toast(tx('file.saved', { name: target.split('/').pop() }));
    },
    [doc, path, queryHidden],
  );
  const saveTo = useCallback(
    async (target: string) => {
      try {
        await write(target);
      } catch (e) {
        toast((e as Error).message, 'error');
      }
    },
    [write],
  );
  /** For the Save dialog's onChoose: a refusal comes back to the dialog instead of a toast. */
  const saveAsTo = write;
  // Ctrl+S too: without Create Content, say why rather than send a save the server refuses (CWBA-783).
  const save = useCallback(async () => {
    if (readOnlyRef.current) return;
    if (!(await canCreateContent())) {
      toast(commonTexts('header.saveNeedsCreate'));
      return;
    }
    if (path) await saveTo(path);
    else setSaveAsOpen(true);
  }, [path, saveTo, setSaveAsOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName ?? '');
      if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        void save();
      } else if (!typing && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) doc.redo();
        else doc.undo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [save, doc]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  return { doc, path, dirty, loading, loadError, save, saveTo, saveAsTo, saveAsOpen, setSaveAsOpen, setPrepare, setReadOnly, ext: EXT[kind] };
}
