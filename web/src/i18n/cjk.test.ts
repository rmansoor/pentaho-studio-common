/* SPDX-FileCopyrightText: 2027 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { describe, expect, it } from 'vitest';

import { languageOf } from '../lib/i18n';

/*
 * CWBA-1461: Traditional Chinese (zh-TW) is drafted from the Simplified texts converted to Traditional characters and
 * Taiwan terms. It must never show a Simplified-only character; zh-HK and zh-Hant users get it too.
 */
const raw = import.meta.glob<string>(['./zh-TW/*.ts'], { eager: true, query: '?raw', import: 'default' });

/** Characters only Simplified Chinese uses; their Traditional forms are 這們個說對時會為發與門開關見實數據庫設刪項選擇錯誤網絡圖報導覽. */
const SIMPLIFIED_ONLY = /[这们个说对时会为发与门开关见实数据库设删项选择错误网络图报导览]/u;

describe('Traditional Chinese (CWBA-1461)', () => {
  it('is what zh-TW, zh-HK and zh-Hant users get', () => {
    for (const l of ['zh_TW', 'zh-HK', 'zh-Hant', 'zh-Hant-HK']) expect(languageOf(l), l).toBe('zh-TW');
  });

  it.each(Object.keys(raw))('%s has no Simplified-only characters', (file) => {
    expect(raw[file]!.split('\n').filter((line) => SIMPLIFIED_ONLY.test(line)), file).toEqual([]);
  });

  it('has a file per area', () => {
    expect(Object.keys(raw).length).toBeGreaterThanOrEqual(6);
  });
});
