import { useQuery } from '@tanstack/react-query';
import { ArrowUp, FileBarChart, FileSpreadsheet, Folder, Home, LayoutDashboard, FileText } from 'lucide-react';
import { useEffect, useState } from 'react';
import { homeFolder, listFolder, type RepoFile } from '../lib/repo';
import { Button, Modal, Spinner, cx, inputCls } from './ui';
import { commonTexts } from '../i18n/common';

const t = commonTexts;

const ICON: Record<string, React.ReactNode> = {
  xview: <FileBarChart size={16} className="text-accent" />,
  xtable: <FileSpreadsheet size={16} className="text-ok" />,
  xboard: <LayoutDashboard size={16} className="text-[#8e44ad]" />,
};

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  mode: 'open' | 'save';
  /** extensions (without dot) to show; empty = everything */
  extensions: string[];
  title: string;
  initialPath?: string; // folder or file
  defaultName?: string;
  onChoose: (path: string) => void;
  /** Open mode: also offer the current folder itself (e.g. "Import this folder"). */
  folderLabel?: string;
  /** Open mode: the confirm button's label (default "Open"). */
  openLabel?: string;
}

export function FileDialog({ open, onOpenChange, mode, extensions, title, initialPath, defaultName, onChoose, folderLabel, openLabel }: Props) {
  const [folder, setFolder] = useState<string | null>(null);
  const [name, setName] = useState(defaultName ?? '');
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(defaultName ?? '');
    setSelected(null);
    if (initialPath) {
      const isFile = /\.[a-z0-9]+$/i.test(initialPath);
      setFolder(isFile ? initialPath.substring(0, initialPath.lastIndexOf('/')) || '/' : initialPath);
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
  const fullSavePath = () => {
    let n = name.trim();
    if (!n) return null;
    if (/[\\/:*?"<>|]/.test(n)) return null;
    if (ext && !n.toLowerCase().endsWith('.' + ext)) n += '.' + ext;
    return `${folder === '/' ? '' : folder}/${n}`;
  };
  const up = () => folder && folder !== '/' && setFolder(folder.substring(0, folder.lastIndexOf('/')) || '/');
  const choose = (f: RepoFile) => {
    if (f.folder) setFolder(f.path);
    else if (mode === 'open') onChoose(f.path);
    else setName(f.name);
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      width={640}
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>{t('fileDialog.cancel')}</Button>
          {mode === 'save' ? (
            <Button variant="primary" disabled={!fullSavePath()} onClick={() => fullSavePath() && onChoose(fullSavePath()!)}>
              {t('fileDialog.save')}
            </Button>
          ) : (
            <>
              {folderLabel && (
                <Button disabled={!folder || folder === '/'} onClick={() => folder && onChoose(folder)}>
                  {folderLabel}
                </Button>
              )}
              <Button variant="primary" disabled={!selected} onClick={() => selected && onChoose(selected)}>
                {openLabel ?? t('fileDialog.open')}
              </Button>
            </>
          )}
        </>
      }
    >
      <div className="mb-2 flex items-center gap-1">
        <Button size="sm" variant="ghost" onClick={up} disabled={!folder || folder === '/'}>
          <ArrowUp size={14} /> {t('fileDialog.up')}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => homeFolder().then(setFolder)}>
          <Home size={14} /> {t('fileDialog.home')}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setFolder('/public')}>
          <Folder size={14} /> {t('fileDialog.public')}
        </Button>
        <div className="ml-2 truncate font-mono text-xs text-ink-soft">{folder}</div>
      </div>
      <div className="h-72 overflow-auto rounded-md border border-line">
        {list.isLoading && (
          <div className="p-3">
            <Spinner label={t('fileDialog.loading')} />
          </div>
        )}
        {list.error && <div className="p-3 text-sm text-danger">{(list.error as Error).message}</div>}
        {visible.map((f) => {
          const e = f.name.split('.').pop() ?? '';
          return (
            <button
              key={f.path}
              className={cx(
                'flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-sunken',
                selected === f.path && 'bg-accent-soft',
              )}
              onClick={() => (f.folder ? choose(f) : mode === 'open' ? setSelected(f.path) : setName(f.name))}
              onDoubleClick={() => choose(f)}
            >
              {f.folder ? <Folder size={16} className="text-[#d4a017]" /> : ICON[e] ?? <FileText size={16} className="text-ink-faint" />}
              <span className="truncate">{f.title && !f.folder ? f.title : f.name}</span>
              {!f.folder && f.title && f.title !== f.name && <span className="ml-auto text-xs text-ink-faint">{f.name}</span>}
            </button>
          );
        })}
        {list.data && visible.length === 0 && <div className="p-3 text-sm text-ink-faint">{t('fileDialog.empty')}</div>}
      </div>
      {mode === 'save' && (
        <div className="mt-3">
          <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-ink-soft">{t('fileDialog.fileName')}</span>
          <input autoFocus className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('fileDialog.placeholder', { ext })} />
        </div>
      )}
    </Modal>
  );
}
