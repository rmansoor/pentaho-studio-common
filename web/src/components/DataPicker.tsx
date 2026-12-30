/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, BadgeCheck, Box, Database, Search, Table2 } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { CONTEXT, metaApi, olapApi } from '../lib/api';
import {
  choiceGroup,
  choiceKey,
  choiceName,
  datasetsApi,
  displayNames,
  pickerSections,
  usefulDescription,
  type DataChoice,
  type DataKind,
  type DataRef,
  type UnusableDataset,
} from '../lib/dataPicker';
import { currentLocale } from '../lib/i18n';
import { commonTexts } from '../i18n/common';
import { Button, Modal, Spinner, cx, inputCls, toast } from './ui';

const t = commonTexts;

export interface DataPickerProps {
  open: boolean;
  onClose: () => void;
  /** What the tool can use; a dataset is offered when it publishes one of these. */
  kinds: DataKind[];
  /**
   * Called with the choice; may return a promise (reading the model as the user, say). The picker waits, closes when
   * it resolves, and shows the message when it fails. Not used with `onSelect`.
   */
  onPick?: (choice: DataChoice) => void | Promise<unknown>;
  /** Data the file already uses, listed first. */
  used?: DataRef[];
  /** The heading for `used` (default "Used in this file"). */
  usedLabel?: string;
  /** Datasets: only certified ones (an administrator's setting in Dashboards). */
  onlyCertified?: boolean;
  title?: string;
  confirmLabel?: string;
  /** Next to the buttons, on the left (Dashboards: the administrator's "only certified" switch). */
  footerStart?: ReactNode;
  /** The selected data's columns beside the list (default on). */
  preview?: boolean;
  /** In the page rather than in a dialog (Analysis starts with it). */
  inline?: boolean;
  /**
   * A list to choose from inside another dialog (Reporting's New report): no buttons, and every selection is reported
   * here at once rather than on a confirm. `value` is the selection the caller holds (null for none).
   */
  onSelect?: (choice: DataChoice) => void;
  value?: DataChoice | null;
  /**
   * One list of datasets and data sources, without the Datasets / All data switch (CWBA-1271: Analytics Studio's New
   * analysis, where the user starts from whichever they want).
   */
  oneList?: boolean;
}

/**
 * One data picker for every Studio tool (CWBA-830): one search box, datasets (certified first), and "All data" grouped
 * by the model or catalog it belongs to, with the model name after names that repeat and descriptions on hover.
 * Every list is what the signed-in user can read.
 */
export function DataPicker(props: DataPickerProps) {
  const { open, onClose, kinds, onPick, used = [], onlyCertified = false, title, confirmLabel, footerStart, preview = true, inline, onSelect, value } = props;
  const withDatasets = kinds.includes('dataset');
  const datasets = useQuery({ queryKey: ['picker-datasets'], queryFn: datasetsApi.list, enabled: open && withDatasets, staleTime: 30_000 });
  // a dataset is a table or a cube underneath: read both lists to know which one it publishes
  const wantModels = kinds.includes('model');
  const wantCubes = kinds.includes('cube');
  const models = useQuery({ queryKey: ['meta-models'], queryFn: metaApi.models, enabled: open && wantModels, staleTime: 5 * 60_000, retry: false });
  const cubes = useQuery({ queryKey: ['olap-cubes'], queryFn: olapApi.cubes, enabled: open && wantCubes, staleTime: 5 * 60_000, retry: false });
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<DataChoice | null>(null);
  // a selection list (onSelect) shows the caller's selection; a picker keeps its own until confirmed
  const chosen = onSelect ? value ?? null : picked;
  const setChosen = (c: DataChoice | null) => {
    setPicked(c);
    if (c && onSelect) onSelect(c);
  };
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'datasets' | 'all' | null>(null);
  useEffect(() => {
    if (open) {
      setChosen(null);
      setSearch('');
      setTab(null);
    }
  }, [open]);

  const sections = useMemo(
    () =>
      pickerSections({
        datasets: datasets.data ?? [],
        models: models.data ?? [],
        cubes: cubes.data ?? [],
        used,
        onlyCertified,
        search,
        kinds,
      }),
    [datasets.data, models.data, cubes.data, used, onlyCertified, search, kinds],
  );
  const loading = (withDatasets && datasets.isLoading) || (wantModels && models.isLoading) || (wantCubes && cubes.isLoading);
  const failed = (wantModels ? models.error : null) ?? (wantCubes ? cubes.error : null);
  const hasDatasets = withDatasets && (datasets.data ?? []).length > 0;
  // tabs only when there are datasets and other data to choose between; else one list
  const tabs = !props.oneList && hasDatasets && (wantModels || wantCubes);
  const shown: 'datasets' | 'all' | 'one' = props.oneList ? 'one' : tabs ? tab ?? 'datasets' : hasDatasets ? 'datasets' : 'all';
  // datasets that can't be picked are listed below the list, with why
  const datasetNotes = shown === 'datasets' || shown === 'one';

  // the names, with the model after names that repeat anywhere in the lists: in all of them, not only those a search
  // leaves, so a name doesn't change while typing
  const names = useMemo(() => {
    const everything = pickerSections({ datasets: datasets.data ?? [], models: models.data ?? [], cubes: cubes.data ?? [], used: [], onlyCertified, search: '', kinds });
    return displayNames([...everything.certified, ...everything.others, ...everything.models, ...everything.cubes]);
  }, [datasets.data, models.data, cubes.data, onlyCertified, kinds]);
  const usedGroup = { label: props.usedLabel ?? t('dataPicker.used'), items: sections.used };
  // one list (CWBA-1271): certified datasets, other datasets, then the data sources grouped by model or catalog
  const sourceGroups = sections.groups.map((g, i) => (shown === 'one' && i === 0 ? { ...g, heading: t('dataPicker.dataSources') } : g));
  // a line between the datasets and the data sources, only when there are datasets above it
  const datasetsAbove = sections.used.length + sections.certified.length + sections.others.length > 0;
  const groups: { label: string; items: DataChoice[]; heading?: string }[] =
    shown === 'datasets'
      ? [
          usedGroup,
          { label: t('dataPicker.certified'), items: sections.certified },
          { label: onlyCertified ? t('dataPicker.others') : t('dataPicker.notCertified'), items: sections.others },
        ]
      : shown === 'one'
        ? [
            usedGroup,
            { label: t('dataPicker.certifiedDatasets'), items: sections.certified },
            { label: t('dataPicker.datasets'), items: sections.others },
            ...sourceGroups,
          ]
        : [usedGroup, ...sections.groups];
  const flat = groups.flatMap((g) => g.items);

  const pick = async (c: DataChoice | null = chosen) => {
    if (!c || busy) return;
    setBusy(true);
    try {
      await onPick?.(c);
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const listId = useId();
  const optionId = (c: DataChoice) => `${listId}-${choiceKey(c).replace(/[^\w-]/g, '_')}`;
  const listRef = useRef<HTMLDivElement>(null);
  const onKey = (e: KeyboardEvent) => {
    if (!flat.length) return;
    const at = chosen ? flat.findIndex((c) => choiceKey(c) === choiceKey(chosen)) : -1;
    const go = (i: number) => {
      e.preventDefault();
      const c = flat[Math.max(0, Math.min(flat.length - 1, i))]!;
      setChosen(c);
      document.getElementById(optionId(c))?.scrollIntoView?.({ block: 'nearest' });
    };
    if (e.key === 'ArrowDown') go(at + 1);
    else if (e.key === 'ArrowUp') go(at - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(flat.length - 1);
    else if (e.key === 'Enter' && chosen && !onSelect) {
      e.preventDefault();
      void pick();
    }
  };

  const row = (c: DataChoice) => {
    const key = choiceKey(c);
    const sel = !!chosen && choiceKey(chosen) === key;
    const d = c.kind === 'dataset' ? c.dataset : null;
    const name = names.get(key) ?? choiceName(c);
    const description =
      c.kind === 'dataset'
        ? usefulDescription(d!.description, d!.name, d!.id)
        : c.kind === 'model'
          ? usefulDescription(c.model.description, c.model.name, c.model.model)
          : null;
    const table = c.kind === 'model' || (c.kind === 'dataset' && !!c.model);
    const kind = d ? t('dataPicker.kindDataset') : table ? t('dataPicker.kindTable') : t('dataPicker.kindData');
    const line = [kind, d?.owner, description].filter(Boolean).join(' · ');
    return (
      <div
        key={key}
        id={optionId(c)}
        role="option"
        aria-selected={sel}
        title={description ? `${name}\n${description}` : name}
        onClick={() => setChosen(c)}
        onDoubleClick={() => !onSelect && void pick(c)}
        className={cx('flex cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-sunken', sel && 'bg-accent-soft')}
      >
        {table ? (
          <Table2 size={15} aria-hidden className="mt-0.5 shrink-0 text-ink-soft" />
        ) : d ? (
          <Database size={15} aria-hidden className="mt-0.5 shrink-0 text-ink-soft" />
        ) : (
          <Box size={15} aria-hidden className="mt-0.5 shrink-0 text-ink-soft" />
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{name}</span>
          <span className="block truncate text-xs text-ink-soft">{line}</span>
        </span>
        {d?.certification && (
          <span
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-ok/10 px-2 py-0.5 text-xs text-ok"
            title={d.certification.note ? t('dataPicker.certifiedByNote', { by: d.certification.by, note: d.certification.note }) : t('dataPicker.certifiedBy', { by: d.certification.by })}
          >
            <BadgeCheck size={12} aria-hidden /> {t('dataPicker.certified')}
          </span>
        )}
        {d?.warning && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-danger/10 px-2 py-0.5 text-xs text-danger" title={d.warning.message ?? ''}>
            <AlertTriangle size={12} aria-hidden /> {t('dataPicker.refreshFailed')}
          </span>
        )}
      </div>
    );
  };

  const noDatasets = !sections.certified.length && !sections.others.length && !sections.unpublished.length && !sections.unusable.length;
  const nothing =
    shown === 'datasets'
      ? noDatasets && (search ? t('dataPicker.noDatasetsMatch') : t('dataPicker.noDatasets'))
      : shown === 'one'
        ? noDatasets && !sections.groups.length && (search ? t('dataPicker.nothingMatches') : t('dataPicker.noDataYet'))
        : !sections.groups.length && (search ? t('dataPicker.nothingMatches') : t('dataPicker.noOtherData'));

  const body = (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <label className="relative min-w-0 flex-1">
          <Search size={14} aria-hidden className="pointer-events-none absolute left-2.5 top-2.5 text-ink-soft" />
          <input
            className={cx(inputCls, 'pl-8')}
            placeholder={t('dataPicker.search')}
            aria-label={t('dataPicker.searchLabel')}
            aria-controls={listId}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={onKey}
            autoFocus
          />
        </label>
        {tabs && (
          <div role="tablist" className="inline-flex rounded-md border border-line p-0.5 text-sm">
            {(['datasets', 'all'] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={shown === v}
                className={cx('rounded px-3 py-1', shown === v ? 'bg-accent-soft font-medium' : 'text-ink-soft')}
                onClick={() => setTab(v)}
              >
                {v === 'datasets' ? t('dataPicker.datasets') : t('dataPicker.allData')}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className={cx('grid min-h-[360px] grid-cols-1 gap-4', preview && 'md:grid-cols-[minmax(0,1fr)_300px]')}>
        <div className="max-h-[52vh] min-w-0 overflow-auto pr-1">
          {loading && <Spinner label={t('dataPicker.readingList')} />}
          {failed && !loading && <p className="px-2 text-sm text-danger">{failed instanceof Error ? failed.message : String(failed)}</p>}
          {!loading && (
            <div
              ref={listRef}
              id={listId}
              role="listbox"
              aria-label={t('dataPicker.list')}
              aria-activedescendant={chosen ? optionId(chosen) : undefined}
              tabIndex={0}
              onKeyDown={onKey}
              className="outline-none"
            >
              {groups.map(
                (g) =>
                  g.items.length > 0 && (
                    <div key={g.label} role="group" aria-label={g.label}>
                      {g.heading && (
                        <div role="presentation" className={cx('mb-1 px-2 text-xs font-semibold uppercase tracking-wide text-ink-soft', datasetsAbove && 'mt-4 border-t border-line pt-3')}>
                          {g.heading}
                        </div>
                      )}
                      <div role="presentation" className="mb-1 mt-3 px-2 text-xs font-semibold text-ink-soft first:mt-0">
                        {g.label}
                      </div>
                      {g.items.map(row)}
                    </div>
                  ),
              )}
            </div>
          )}
          {!loading && datasetNotes && sections.unpublished.length > 0 && (
            <section>
              <h3 className="mb-1 mt-3 px-2 text-xs font-semibold text-ink-soft">{t('dataPicker.notPublished')}</h3>
              <ul className="space-y-0.5">
                {sections.unpublished.map((d) => (
                  <li key={d.id} className="flex items-center gap-2 px-2 py-1.5 text-sm text-ink-faint" title={t('dataPicker.publishFirst')}>
                    <Database size={15} aria-hidden className="shrink-0" /> <span className="truncate">{d.name}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {!loading && datasetNotes && sections.unusable.length > 0 && (
            <section aria-labelledby="data-picker-unusable">
              <h3 id="data-picker-unusable" className="mb-1 mt-3 px-2 text-xs font-semibold text-ink-soft">
                {t('dataPicker.cantUseHere')}
              </h3>
              <ul className="space-y-0.5">
                {sections.unusable.map((u) => (
                  <UnusableRow key={u.dataset.id} item={u} />
                ))}
              </ul>
            </section>
          )}
          {!loading && shown === 'datasets' && onlyCertified && <p className="mt-3 px-2 text-xs text-ink-soft">{t('dataPicker.onlyCertifiedNote')}</p>}
          {!loading && !failed && nothing && <p className="px-2 text-sm text-ink-soft">{nothing}</p>}
        </div>
        {preview && <DataPreview choice={chosen} name={chosen ? names.get(choiceKey(chosen)) ?? choiceName(chosen) : ''} />}
      </div>
    </>
  );
  const buttons = (
    <>
      {footerStart}
      <span className="flex-1" />
      {!inline && <Button onClick={onClose}>{t('dataPicker.cancel')}</Button>}
      <Button variant="primary" disabled={!chosen || busy} onClick={() => void pick()}>
        {busy ? t('dataPicker.reading') : confirmLabel ?? t('dataPicker.useData')}
      </Button>
    </>
  );
  if (inline || onSelect)
    return (
      <section aria-label={title ?? t('dataPicker.title')} className="flex flex-col">
        {body}
        {!onSelect && <div className="mt-3 flex items-center gap-2">{buttons}</div>}
      </section>
    );
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title={title ?? t('dataPicker.title')} width={preview ? 860 : 560} footer={buttons}>
      {body}
    </Modal>
  );
}

/** The selected data's columns: a dataset's profile (its first 1,000 rows), a model's columns, or a cube's fields. */
export function DataPreview({ choice, name }: { choice: DataChoice | null; name: string }) {
  const datasetId = choice?.kind === 'dataset' ? choice.dataset.id : null;
  const model = choice?.kind === 'model' ? choice.model : null;
  const cube = choice?.kind === 'cube' ? choice.cube : choice?.kind === 'dataset' && !choice.model ? choice.cube ?? null : null;
  const profile = useQuery({ queryKey: ['dataset-profile', datasetId], queryFn: () => datasetsApi.profile(datasetId!), enabled: !!datasetId, staleTime: 5 * 60_000, retry: false });
  const modelQ = useQuery({ queryKey: ['metaModel', model?.domain, model?.model], queryFn: () => metaApi.model(model!.domain, model!.model), enabled: !!model, staleTime: 10 * 60_000, retry: false });
  const cubeQ = useQuery({ queryKey: ['cube', cube?.catalog, cube?.cube], queryFn: () => olapApi.cube(cube!.catalog, cube!.cube), enabled: !!cube && !datasetId, staleTime: 10 * 60_000, retry: false });
  if (!choice) return <aside className="rounded-md border border-dashed border-line p-3 text-sm text-ink-soft">{t('dataPicker.pickToSee')}</aside>;
  const d = choice.kind === 'dataset' ? choice.dataset : null;
  const description =
    choice.kind === 'dataset'
      ? usefulDescription(d!.description, d!.name, d!.id)
      : choice.kind === 'model'
        ? usefulDescription(choice.model.description, choice.model.name, choice.model.model)
        : null;
  const cols: { name: string; type: string; note?: string }[] = profile.data
    ? profile.data.columns.map((c) => ({
        name: c.name,
        type: c.type.toLowerCase(),
        note: c.distinct != null ? (c.empty ? t('dataPicker.distinctEmpty', { distinct: c.distinct, empty: c.empty }) : t('dataPicker.distinct', { distinct: c.distinct })) : undefined,
      }))
    : modelQ.data
      ? modelQ.data.categories.flatMap((c) => c.columns.map((col) => ({ name: col.name, type: col.dataType.toLowerCase(), note: c.name })))
      : cubeQ.data
        ? [
            ...cubeQ.data.measures.map((m) => ({ name: m.caption, type: t('dataPicker.measure') })),
            ...cubeQ.data.dimensions.flatMap((dim) => dim.hierarchies.flatMap((h) => h.levels.map((l) => ({ name: l.caption, type: t('dataPicker.level'), note: dim.caption })))),
          ]
        : [];
  const pending = profile.isLoading || modelQ.isLoading || cubeQ.isLoading;
  const error = profile.error ?? modelQ.error ?? cubeQ.error;
  const group = choiceGroup(choice);
  return (
    <aside className="flex min-w-0 flex-col rounded-md border border-line p-3 text-sm" aria-label={name}>
      <p className="font-medium">{name}</p>
      {group && <p className="text-xs text-ink-soft">{group}</p>}
      {description && <p className="mt-1 text-xs text-ink-soft">{description}</p>}
      {d?.certification && (
        <p className="text-xs text-ok">
          {d.certification.note ? t('dataPicker.certifiedByNote', { by: d.certification.by, note: d.certification.note }) : t('dataPicker.certifiedBy', { by: d.certification.by })}
        </p>
      )}
      {d?.warning && (
        <p className="text-xs text-danger">
          {d.warning.at ? t('dataPicker.lastRefreshFailedAt', { at: new Date(d.warning.at).toLocaleString(currentLocale()) }) : t('dataPicker.lastRefreshFailed')}
        </p>
      )}
      {profile.data && <p className="text-xs text-ink-soft">{profile.data.truncated ? t('dataPicker.firstRows', { count: profile.data.rows }) : t('dataPicker.rows', { count: profile.data.rows })}</p>}
      <div className="mt-2 min-h-0 flex-1 overflow-auto">
        {pending && <Spinner label={t('dataPicker.readingColumns')} />}
        {error && !pending && (
          <p className="text-xs text-ink-soft">{t(d ? 'dataPicker.columnsFailedPreview' : 'dataPicker.columnsFailed', { error: error instanceof Error ? error.message : '' })}</p>
        )}
        <ul className="space-y-1">
          {cols.slice(0, 60).map((c, i) => (
            <li key={i} className="flex items-baseline gap-2">
              <span className="min-w-0 flex-1 truncate">{c.name}</span>
              <span className="shrink-0 font-mono text-xs text-ink-soft">{c.type}</span>
              {c.note && <span className="hidden max-w-[40%] shrink-0 truncate text-xs text-ink-faint sm:inline">{c.note}</span>}
            </li>
          ))}
        </ul>
        {cols.length > 60 && <p className="mt-1 text-xs text-ink-faint">{t('dataPicker.andMore', { count: cols.length - 60 })}</p>}
      </div>
    </aside>
  );
}

/**
 * A published dataset this tool can't use, and why (CWBA-1039). "Open in Datasets" only for a user the server says may
 * change it (asked for this row alone, so the list costs nothing more); everyone else is told to ask its owner.
 */
function UnusableRow({ item: { dataset: d, reason } }: { item: UnusableDataset }) {
  // editing the dataset doesn't help with row security, so no link is offered (and nothing is asked) for it
  const editable = useQuery({ queryKey: ['dataset-access', d.id], queryFn: () => datasetsApi.canEdit(d.id), staleTime: 60_000, retry: false, enabled: reason !== 'rowSecurity' });
  return (
    <li className="px-2 py-1.5 text-sm text-ink-faint" data-testid="unusable-dataset">
      <span className="flex items-center gap-2">
        <Database size={15} aria-hidden className="shrink-0" /> <span className="truncate">{d.name}</span>
      </span>
      <span className="ml-6 block text-xs text-ink-soft">
        {t(`dataPicker.${reason}`)}{' '}
        {reason === 'rowSecurity' ? (
          t('dataPicker.useInReport')
        ) : editable.data === true ? (
          <a className="text-accent underline" href={`${CONTEXT}/console/datasets/${encodeURIComponent(d.id)}`} target="_top">
            {t('dataPicker.openInDatasets')}
          </a>
        ) : (
          t(reason === 'noMeasures' ? 'dataPicker.askOwnerMeasure' : 'dataPicker.askOwner')
        )}
      </span>
    </li>
  );
}
