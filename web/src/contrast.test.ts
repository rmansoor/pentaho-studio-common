/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { describe, expect, it } from 'vitest';
import css from './index.css?raw';
import theme from '../node_modules/@helix/ui/src/theme.css?raw';

/*
 * CWBA-748: the faint text colour (--color-ink-faint, a mix of the Helix muted colour into the page colour) meets WCAG
 * AA, 4.5:1, on the surface, the page and sunken panels, in the light and the dark theme. The colours are the Helix
 * theme's own (@helix/ui theme.css), and the mixes are the ones index.css declares.
 */


type Rgb = [number, number, number];
const hex = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
const mix = (a: Rgb, b: Rgb, p: number): Rgb => a.map((x, i) => x * p + b[i]! * (1 - p)) as Rgb;
const luminance = (c: Rgb) => {
  const [r, g, b] = c.map((x) => (x / 255 <= 0.03928 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: Rgb, b: Rgb) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

/** The theme's tokens in one block (the first is light, the dark media query's is dark), palette names resolved. */
const tokens = (block: string): Record<string, string> => {
  const palette = Object.fromEntries([...theme.matchAll(/--(hx-palette-[\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]));
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/--(hx-[\w-]+):\s*([^;]+);/g)) {
    const v = m[2]!.trim();
    const ref = /^var\(--(hx-palette-[\w-]+)\)$/.exec(v);
    out[m[1]!] = ref ? palette[ref[1]!]! : v;
  }
  return out;
};
const percent = (name: string) => Number(new RegExp(`--color-${name}:\\s*color-mix\\(in srgb, var\\(--hx-[\\w-]+\\) (\\d+)%`).exec(css)![1]) / 100;

const light = tokens(theme.slice(theme.indexOf(':root'), theme.indexOf('@media')));
const dark = tokens(theme.slice(theme.indexOf('prefers-color-scheme: dark')));

describe('faint text contrast (CWBA-748)', () => {
  for (const [mode, t] of [['light', light], ['dark', dark]] as const) {
    it(`is at least 4.5:1 on every background, ${mode}`, () => {
      const bg = hex(t['hx-bg']!);
      const accentSoft = t['hx-accent-soft']!.startsWith('#') ? hex(t['hx-accent-soft']!) : bg;
      const faint = mix(hex(t['hx-fg-muted']!), bg, percent('ink-faint'));
      const sunken = mix(accentSoft, bg, percent('sunken'));
      for (const [where, back] of [['surface', hex(t['hx-surface']!)], ['page', bg], ['sunken', sunken]] as const) {
        expect(contrast(faint, back), `${mode} on the ${where}`).toBeGreaterThanOrEqual(4.5);
      }
    });
  }
});
