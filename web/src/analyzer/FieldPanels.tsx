/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

/**
 * The cube query builder's field list and layout (Rows, Columns, Measures, Filters), shared by Analytics Studio and
 * the dashboard builder (CWBA-302). Moved unchanged from Analytics Studio; the host supplies the DndContext.
 */
import { useDraggable, useDroppable } from '@dnd-kit/core';
import { ChevronDown, ChevronRight, Filter, Layers, MoreHorizontal, Ruler, Search, X } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Menu, cx, inputCls, type MenuItem } from '../components/ui';
import { analysisTexts as t } from '../i18n/analysis';
import type { AnalysisSpec, CubeMeta, LevelMeta, MeasureMeta } from '../lib/types';
import type { DragItem, Zone } from './fields';

// ---------------- field list ----------------
function DraggableField({
  id,
  item,
  children,
  menu,
  onDefault,
}: {
  id: string;
  item: DragItem;
  children: ReactNode;
  menu: MenuItem[];
  onDefault: () => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id, data: item });
  return (
    <div className={cx('group flex items-center rounded-md hover:bg-sunken', isDragging && 'opacity-40')}>
      <div
        ref={setNodeRef}
        {...attributes}
        {...listeners}
        role="button"
        title={t('fieldList.dragTitle')}
        onDoubleClick={onDefault}
        className="flex min-w-0 flex-1 cursor-grab items-center gap-2 px-2 py-1 text-left text-[13px] text-ink"
      >
        {children}
      </div>
      <Menu
        items={menu}
        align="end"
        trigger={
          <button className="mr-1 rounded p-0.5 text-ink-faint opacity-0 hover:bg-black/5 hover:text-ink focus:opacity-100 group-hover:opacity-100" aria-label={t('fieldList.actions')}>
            <MoreHorizontal size={14} />
          </button>
        }
      />
    </div>
  );
}

export function FieldList({
  meta,
  spec,
  onAdd,
}: {
  meta: CubeMeta;
  spec: AnalysisSpec;
  onAdd: (item: DragItem, zone: Zone) => void;
}) {
  const [q, setQ] = useState('');
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const used = useMemo(
    () => new Set([...spec.rows, ...spec.columns].map((l) => l.level).concat(spec.measures.map((m) => m.base ?? ''))),
    [spec],
  );
  const match = (s: string) => !q || s.toLowerCase().includes(q.toLowerCase());
  const levelMenu = (l: LevelMeta, hierarchy: string): MenuItem[] => {
    const item: DragItem = { from: 'list', kind: 'level', level: l, hierarchy };
    return [
      { label: t('fieldList.addToRows'), onSelect: () => onAdd(item, 'rows') },
      { label: t('fieldList.addToColumns'), onSelect: () => onAdd(item, 'columns') },
      { label: t('fieldList.filter'), icon: <Filter size={14} />, onSelect: () => onAdd(item, 'filters') },
    ];
  };
  const measureMenu = (m: MeasureMeta): MenuItem[] => [
    { label: t('fieldList.addToMeasures'), onSelect: () => onAdd({ from: 'list', kind: 'measure', measure: m }, 'measures') },
  ];

  const groups = [
    {
      key: '__measures',
      caption: t('fieldList.measures'),
      items: meta.measures.filter((m) => match(m.caption)).map((m) => (
        <DraggableField key={m.uniqueName} id={`list:${m.uniqueName}`} item={{ from: 'list', kind: 'measure', measure: m }} menu={measureMenu(m)} onDefault={() => onAdd({ from: 'list', kind: 'measure', measure: m }, 'measures')}>
          <Ruler size={14} className="shrink-0 text-accent" />
          <span className={cx('truncate', used.has(m.uniqueName) && 'font-semibold')}>{m.caption}</span>
        </DraggableField>
      )),
    },
    ...meta.dimensions.map((d) => ({
      key: d.uniqueName,
      caption: d.caption,
      items: d.hierarchies.flatMap((h) =>
        h.levels
          .filter((l) => match(l.caption) || match(d.caption))
          .map((l) => (
            <DraggableField key={l.uniqueName} id={`list:${l.uniqueName}`} item={{ from: 'list', kind: 'level', level: l, hierarchy: h.uniqueName }} menu={levelMenu(l, h.uniqueName)} onDefault={() => onAdd({ from: 'list', kind: 'level', level: l, hierarchy: h.uniqueName }, 'rows')}>
              <Layers size={14} className="shrink-0 text-[#b38600]" />
              <span className={cx('truncate', used.has(l.uniqueName) && 'font-semibold')}>
                {l.caption}
                {d.hierarchies.length > 1 && <span className="text-ink-faint"> · {h.caption}</span>}
              </span>
              {l.cardinality > 0 && <span className="ml-auto text-xs text-ink-faint">{l.cardinality.toLocaleString()}</span>}
            </DraggableField>
          )),
      ),
    })),
  ].filter((g) => g.items.length);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="px-3 pb-2 pt-3">
        <div className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{t('fieldList.fields')}</div>
        <div className="truncate text-sm font-medium text-ink" title={`${meta.catalog} · ${meta.cube}`}>
          {meta.caption || meta.cube}
        </div>
        <div className="relative mt-2">
          <Search size={14} className="absolute left-2 top-2 text-ink-faint" />
          <input className={cx(inputCls, 'pl-7')} placeholder={t('fieldList.find')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('fieldList.find')} />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-2 pb-3">
        {groups.map((g) => (
          <div key={g.key} className="mb-1">
            <button
              className="flex min-h-7 w-full items-center gap-1 rounded px-1 py-1 text-xs font-semibold uppercase tracking-wide text-ink-soft hover:text-ink"
              onClick={() => setClosed((c) => ({ ...c, [g.key]: !c[g.key] }))}
            >
              {closed[g.key] && !q ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
              {g.caption}
            </button>
            {(!closed[g.key] || q) && <div className="pl-2">{g.items}</div>}
          </div>
        ))}
        <p className="mt-3 px-2 text-xs text-ink-faint">{t('fieldList.help')}</p>
      </div>
    </div>
  );
}

// ---------------- layout zones ----------------
function DropZone({ zone, title, hint, children, empty }: { zone: Zone; title: string; hint: string; children: ReactNode; empty: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: `zone:${zone}`, data: { zone } });
  return (
    <div className="mb-4">
      <div className="mb-1 flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-ink-soft">{title}</div>
      <div
        ref={setNodeRef}
        className={cx(
          'flex min-h-[40px] flex-col gap-1 rounded-lg border border-dashed p-1 transition-colors',
          isOver ? 'border-accent bg-accent-soft' : 'border-line',
        )}
      >
        {children}
        {empty && <div className="px-2 py-1.5 text-xs text-ink-faint">{hint}</div>}
      </div>
    </div>
  );
}

function Chip({
  id,
  item,
  label,
  kind,
  menu,
  onRemove,
  badge,
}: {
  id: string;
  item: DragItem;
  label: string;
  kind: 'level' | 'measure' | 'filter';
  menu: MenuItem[];
  onRemove: () => void;
  badge?: ReactNode;
}) {
  const drag = useDraggable({ id, data: item, disabled: kind === 'filter' });
  const drop = useDroppable({ id: `drop-${id}`, data: { before: item }, disabled: kind === 'filter' });
  return (
    <div ref={drop.setNodeRef} className={cx(drop.isOver && 'border-t-2 border-accent')}>
      <div
        ref={drag.setNodeRef}
        className={cx('chip', kind === 'measure' ? 'chip-measure' : kind === 'level' ? 'chip-level' : 'border-line bg-surface', drag.isDragging && 'opacity-40')}
      >
        <span {...drag.attributes} {...drag.listeners} className="min-w-0 flex-1 cursor-grab truncate" title={label}>
          {label}
        </span>
        {badge}
        <Menu
          items={menu}
          align="end"
          trigger={
            <button className="inline-grid size-6 shrink-0 place-items-center rounded text-ink-soft hover:bg-black/5" aria-label={t('layout.options', { label })}>
              <ChevronDown size={14} />
            </button>
          }
        />
        <button className="inline-grid size-6 shrink-0 place-items-center rounded text-ink-soft hover:bg-black/5" aria-label={t('layout.remove', { label })} onClick={onRemove}>
          <X size={13} />
        </button>
      </div>
    </div>
  );
}

export function LayoutPanel({
  spec,
  chartMode,
  levelMenu,
  measureMenu,
  filterMenu,
  onRemoveLevel,
  onRemoveMeasure,
  onRemoveFilter,
  filterLabel,
}: {
  spec: AnalysisSpec;
  chartMode: boolean;
  levelMenu: (level: string, axis: 'rows' | 'columns') => MenuItem[];
  measureMenu: (id: string) => MenuItem[];
  filterMenu: (id: string) => MenuItem[];
  onRemoveLevel: (level: string) => void;
  onRemoveMeasure: (id: string) => void;
  onRemoveFilter: (id: string) => void;
  filterLabel: (id: string) => string;
}) {
  const levelBadge = (sort?: string | null, sub?: boolean) =>
    (sort || sub) && <span className="text-xs font-semibold text-ink-soft">{[sort === 'ASC' ? 'A→Z' : sort === 'DESC' ? 'Z→A' : '', sub ? 'Σ' : ''].filter(Boolean).join(' ')}</span>;
  return (
    <div className="h-full overflow-auto p-3">
      <DropZone zone="rows" title={t(chartMode ? 'layout.xAxis' : 'layout.rows')} hint={t('layout.dropLevels')} empty={!spec.rows.length}>
        {spec.rows.map((l, i) => (
          <Chip key={l.level} id={`rows:${l.level}`} item={{ from: 'rows', kind: 'level', index: i }} label={l.caption} kind="level" menu={levelMenu(l.level, 'rows')} onRemove={() => onRemoveLevel(l.level)} badge={levelBadge(l.sort, l.showSubtotals)} />
        ))}
      </DropZone>
      <DropZone zone="columns" title={t(chartMode ? 'layout.series' : 'layout.columns')} hint={t('layout.dropLevels')} empty={!spec.columns.length}>
        {spec.columns.map((l, i) => (
          <Chip key={l.level} id={`columns:${l.level}`} item={{ from: 'columns', kind: 'level', index: i }} label={l.caption} kind="level" menu={levelMenu(l.level, 'columns')} onRemove={() => onRemoveLevel(l.level)} badge={levelBadge(l.sort)} />
        ))}
      </DropZone>
      <DropZone zone="measures" title={t('layout.measures')} hint={t('layout.dropMeasures')} empty={!spec.measures.length}>
        {spec.measures.map((m, i) => (
          <Chip
            key={m.id}
            id={`measures:${m.id}`}
            item={{ from: 'measures', kind: 'measure', index: i }}
            label={m.caption}
            kind="measure"
            menu={measureMenu(m.id)}
            onRemove={() => onRemoveMeasure(m.id)}
            badge={(m.sort || (m.kind !== 'base')) && <span className="text-xs font-semibold text-ink-soft">{[m.kind !== 'base' ? 'ƒ' : '', m.sort === 'DESC' ? '↓' : m.sort === 'ASC' ? '↑' : ''].join(' ')}</span>}
          />
        ))}
      </DropZone>
      <DropZone zone="filters" title={t('layout.filters')} hint={t('layout.dropFilter')} empty={!spec.filters.length}>
        {spec.filters.map((f) => (
          <Chip key={f.id} id={`filters:${f.id}`} item={{ from: 'filters', kind: 'level', index: 0 }} label={filterLabel(f.id)} kind="filter" menu={filterMenu(f.id)} onRemove={() => onRemoveFilter(f.id)} />
        ))}
      </DropZone>
    </div>
  );
}
