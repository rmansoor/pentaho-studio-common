/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Button, Field, Modal, cx, inputCls } from '../components/ui';
import { commonTexts } from '../i18n/common';
import { reportTexts } from '../i18n/report';
import { reportEditorTexts as t } from '../i18n/reportEditors';
import { PRESETS, messageSamples, today, type FormatKind, type FormatPreset } from './formatPatterns';

/** The message syntax, shown as it is in every language. */
const MESSAGE_EXAMPLES = '$(FIELD), $(FIELD, number, #,##0.00), $(FIELD, date, MMMM dd, yyyy)';

export interface FormatPreviewRequest { kind: FormatKind; pattern: string; sample?: string; values?: Record<string, string>; nullText?: string }
export interface FormatPreview {
  ok: boolean;
  text?: string;
  /** The sample was empty, so the null text shows. */
  null?: boolean;
  /** The pattern can't be used (the report shows the null text). */
  patternError?: string;
  error?: string;
}

/**
 * The format editor of both report editors (RD-2.4, CWBA-242; shared since CWBA-382): a number, date or message
 * pattern with presets and a live preview on sample values. Each editor gives its own `preview`, so the samples look
 * as they will in its report. The null text (shown when the value is empty, or when the pattern can't be used) is
 * offered where the report can keep one.
 */
export function FormatEditor({ open, kind, pattern, nullText, preview: show, presets = PRESETS[kind], unusable, title, onCancel, onSave }: {
  open: boolean;
  kind: FormatKind;
  pattern: string;
  /** Left out where the report can't keep one. */
  nullText?: string;
  preview: (req: FormatPreviewRequest, signal?: AbortSignal) => FormatPreview | Promise<FormatPreview>;
  presets?: FormatPreset[];
  /** Why this editor can't save the pattern, if it can't. */
  unusable?: (pattern: string) => string | undefined;
  title?: string;
  onCancel: () => void;
  onSave: (pattern: string, nullText: string) => void;
}) {
  const [p, setP] = useState(pattern);
  const [n, setN] = useState(nullText ?? '');
  const [samples, setSamples] = useState<string[]>(kind === 'number' ? ['1234567.891', '-1234.5', '0'] : [today()]);
  const [values, setValues] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!open) return;
    setP(pattern);
    setN(nullText ?? '');
    setSamples(kind === 'number' ? ['1234567.891', '-1234.5', '0'] : [today()]);
    setValues(messageSamples(pattern));
  }, [open, pattern, nullText, kind]);
  useEffect(() => { if (kind === 'message') setValues((v) => messageSamples(p, v)); }, [p, kind]);
  const [debounced, setDebounced] = useState({ p, n, samples, values });
  useEffect(() => {
    const t = setTimeout(() => setDebounced({ p, n, samples, values }), 250);
    return () => clearTimeout(t);
  }, [p, n, samples, values]);
  const rows = useMemo(() => (kind === 'message' ? [''] : [...debounced.samples, '']), [kind, debounced.samples]);
  const preview = useQuery({
    queryKey: ['formatPreview', kind, debounced],
    enabled: open,
    retry: false,
    staleTime: Infinity,
    queryFn: ({ signal }) => Promise.all(rows.map(async (s) => show(
      kind === 'message' ? { kind, pattern: debounced.p, values: debounced.values, nullText: debounced.n } : { kind, pattern: debounced.p, sample: s, nullText: debounced.n }, signal))),
  });
  const refused = unusable?.(p);
  const patternError = refused ?? preview.data?.find((r) => r.patternError)?.patternError ?? preview.data?.find((r) => !r.ok)?.error;
  return (
    <Modal open={open} onOpenChange={(o) => { if (!o) onCancel(); }} width={640}
      title={title ?? t(kind === 'message' ? 'format.message' : kind === 'number' ? 'format.numberFormat' : 'format.dateFormat')}
      description={kind === 'message' ? t('format.messageHelp', { examples: MESSAGE_EXAMPLES }) : t('format.patternHelp')}
      footer={<>
        <Button variant="ghost" onClick={onCancel}>{commonTexts('fileDialog.cancel')}</Button>
        <Button disabled={!!refused || !!preview.data?.some((r) => !r.ok)} onClick={() => onSave(p, n)}>{commonTexts('fileDialog.save')}</Button>
      </>}>
      <div className="grid grid-cols-[minmax(0,1fr)_200px] gap-4">
        <div>
          <Field label={t(kind === 'message' ? 'format.message' : 'format.pattern')}>
            <input aria-label={t('format.pattern')} className={cx(inputCls, 'font-mono')} value={p} onChange={(e) => setP(e.target.value)} />
          </Field>
          {nullText !== undefined && (
            <Field label={t('format.nullText')} hint={t('format.nullTextHint')}>
              <input aria-label={t('format.nullText')} className={inputCls} value={n} onChange={(e) => setN(e.target.value)} />
            </Field>
          )}
          {patternError && <div role="alert" className="mb-2 text-xs text-danger">{patternError}</div>}
          <div className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{t('format.preview')}</div>
          <table aria-label={t('format.preview')} className="mt-1 w-full text-xs">
            <tbody>
              {kind === 'message' ? (
                <>
                  {Object.keys(values).map((k) => (
                    <tr key={k}><td className="pr-2 font-mono text-ink-soft">{k}</td>
                      <td><input aria-label={t('format.sampleField', { field: k })} className={cx(inputCls, 'h-6')} value={values[k]} onChange={(e) => setValues({ ...values, [k]: e.target.value })} /></td></tr>
                  ))}
                  <tr><td className="pr-2 text-ink-soft">{t('format.shows')}</td><td className="py-1 font-medium" data-preview="0">{preview.data?.[0]?.text ?? '…'}</td></tr>
                </>
              ) : rows.map((_s, i) => (
                <tr key={i}>
                  <td className="w-1/2 py-0.5 pr-2">
                    {i < samples.length
                      ? <input aria-label={t('format.sample', { number: String(i + 1) })} className={cx(inputCls, 'h-6 font-mono')} value={samples[i]} onChange={(e) => setSamples(samples.map((x, j) => (j === i ? e.target.value : x)))} />
                      : <span className="text-ink-faint">{reportTexts('formula.empty')}</span>}
                  </td>
                  <td className={cx('py-0.5 font-medium', preview.data?.[i]?.null && 'italic text-ink-soft')} data-preview={i}>{preview.data?.[i]?.text ?? '…'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-soft">{t('format.commonFormats')}</div>
          <ul className="flex flex-col gap-0.5">
            {presets.map((x) => (
              <li key={x.pattern}><button className="w-full rounded px-1.5 py-1 text-left text-xs hover:bg-sunken" onClick={() => setP(x.pattern)}>
                <span className="block">{x.label}</span>{x.pattern && <code className="text-xs text-ink-faint">{x.pattern}</code>}</button></li>
            ))}
          </ul>
        </div>
      </div>
    </Modal>
  );
}
