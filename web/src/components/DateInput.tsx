/* SPDX-FileCopyrightText: 2027 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { currentLocale } from "../lib/i18n";
import { firstDayOfWeek, monthNames, weekdayNames } from "../lib/localeFormats";
import { sharedTexts } from "../i18n/shared";
import { cx, inputCls } from "./ui";

/** "2026-03-05" -> [2026, 2, 5] (month from 0), or null. */
function parts(iso: string): [number, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? [Number(m[1]), Number(m[2]) - 1, Number(m[3])] : null;
}

const iso = (y: number, m: number, d: number) =>
  `${String(y).padStart(4, "0")}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/** The date as the locale writes it ("5. März 2026", "2026年3月5日"). */
export function formatDay(
  value: string,
  locale: string = currentLocale(),
): string {
  const p = parts(value);
  return p
    ? new Intl.DateTimeFormat(locale, {
        dateStyle: "medium",
        timeZone: "UTC",
      }).format(Date.UTC(p[0], p[1], p[2]))
    : "";
}

/**
 * The days shown for a month: from the locale's first day of the week before the 1st, whole weeks; null for the days
 * of the months around it.
 */
export function monthGrid(
  year: number,
  month: number,
  firstDay: number,
): (number | null)[] {
  const start =
    (new Date(Date.UTC(year, month, 1)).getUTCDay() - firstDay + 7) % 7;
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells: (number | null)[] = [
    ...Array<null>(start).fill(null),
    ...Array.from({ length: days }, (_, i) => i + 1),
  ];
  while (cells.length % 7) cells.push(null);
  return cells;
}

/**
 * CWBA-1463: a date field whose calendar follows the viewer's locale: its month and day names and its first day of
 * the week (a browser's own date field follows the browser, not the language chosen in Helix). The value is ISO
 * ("2026-03-05", or "" for none), as an <input type="date"> gives.
 */
export function DateInput({
  value,
  onChange,
  min,
  max,
  label,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  label?: string;
  className?: string;
}) {
  const t = sharedTexts;
  const locale = currentLocale();
  const today = new Date();
  const start = parts(value) ?? [
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  ];
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<[number, number]>([start[0], start[1]]);
  const first = firstDayOfWeek(locale);
  const months = useMemo(() => monthNames(locale), [locale]);
  const days = useMemo(() => weekdayNames(locale, "narrow"), [locale]);
  const longDays = useMemo(() => weekdayNames(locale, "long"), [locale]);
  const [y, m] = view;
  const move = (by: number) =>
    setView(([yy, mm]) => [
      yy + Math.floor((mm + by) / 12),
      (((mm + by) % 12) + 12) % 12,
    ]);
  const outside = (d: string) => (!!min && d < min) || (!!max && d > max);
  const pick = (d: string) => {
    onChange(d);
    setOpen(false);
  };
  const todayIso = iso(today.getFullYear(), today.getMonth(), today.getDate());

  // its own small panel (no portal library): the Studio plugins that link this file keep one React
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e: MouseEvent) =>
      box.current && !box.current.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <span ref={box} className="relative inline-block">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={
          label
            ? `${label}: ${formatDay(value, locale) || t("date.choose")}`
            : undefined
        }
        className={cx(inputCls, "flex items-center gap-2 text-left", className)}
        onClick={() => {
          if (!open) setView([start[0], start[1]]);
          setOpen(!open);
        }}
      >
        <CalendarDays
          size={14}
          className="shrink-0 text-ink-faint"
          aria-hidden
        />
        <span className={cx("truncate", !value && "text-ink-faint")}>
          {formatDay(value, locale) || t("date.choose")}
        </span>
      </button>
      {open && (
        <div
          role="dialog"
          aria-label={label ?? t("date.choose")}
          className="menu-panel absolute left-0 top-full z-50 mt-1 w-72 p-3"
        >
          <div className="mb-2 flex items-center gap-1">
            <button
              type="button"
              className="rounded p-1 hover:bg-surface-2"
              aria-label={t("date.previousMonth")}
              onClick={() => move(-1)}
            >
              <ChevronLeft size={16} aria-hidden />
            </button>
            <select
              aria-label={t("date.month")}
              className={cx(inputCls, "h-7 flex-1 px-1")}
              value={m}
              onChange={(e) => setView([y, Number(e.target.value)])}
            >
              {months.map((name, i) => (
                <option key={name} value={i}>
                  {name}
                </option>
              ))}
            </select>
            <input
              aria-label={t("date.year")}
              className={cx(inputCls, "h-7 w-20 px-1")}
              type="number"
              value={y}
              onChange={(e) =>
                e.target.value && setView([Number(e.target.value), m])
              }
            />
            <button
              type="button"
              className="rounded p-1 hover:bg-surface-2"
              aria-label={t("date.nextMonth")}
              onClick={() => move(1)}
            >
              <ChevronRight size={16} aria-hidden />
            </button>
          </div>
          <table className="w-full text-center text-sm" role="grid">
            <thead>
              <tr>
                {days.map((d, i) => (
                  <th
                    key={longDays[i]}
                    scope="col"
                    abbr={longDays[i]}
                    className="pb-1 text-xs font-medium text-ink-faint"
                  >
                    {d}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from(
                { length: monthGrid(y, m, first).length / 7 },
                (_, w) => (
                  <tr key={w}>
                    {monthGrid(y, m, first)
                      .slice(w * 7, w * 7 + 7)
                      .map((d, i) => {
                        if (d === null) return <td key={i} />;
                        const day = iso(y, m, d);
                        return (
                          <td key={i}>
                            <button
                              type="button"
                              disabled={outside(day)}
                              aria-pressed={day === value}
                              aria-label={formatDay(day, locale)}
                              onClick={() => pick(day)}
                              className={cx(
                                "h-8 w-8 rounded-md disabled:opacity-30",
                                day === value
                                  ? "bg-accent text-accent-ink"
                                  : "hover:bg-surface-2",
                                day === todayIso &&
                                  day !== value &&
                                  "font-semibold text-accent",
                              )}
                            >
                              {d}
                            </button>
                          </td>
                        );
                      })}
                  </tr>
                ),
              )}
            </tbody>
          </table>
          <div className="mt-2 flex justify-between text-xs">
            <button
              type="button"
              className="text-accent hover:underline"
              disabled={outside(todayIso)}
              onClick={() => pick(todayIso)}
            >
              {t("date.today")}
            </button>
            {value && (
              <button
                type="button"
                className="text-ink-soft hover:underline"
                onClick={() => pick("")}
              >
                {t("date.clear")}
              </button>
            )}
          </div>
        </div>
      )}
    </span>
  );
}
