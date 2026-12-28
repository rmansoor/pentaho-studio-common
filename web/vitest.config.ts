/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { defineConfig } from 'vitest/config';

// CSS is emptied in tests unless included: contrast.test.ts reads index.css and the Helix theme as text (CWBA-748).
export default defineConfig({ test: { environment: 'jsdom', css: { include: [/(index|theme)\.css/] } } });
