import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Recap } from './compare.ts';

export const RECAP_DATA = 'app/domains/recaps/data/recaps.json';
export function loadRecaps(root = process.cwd()): Recap[] {
  const path = join(root, RECAP_DATA);
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')).recaps : [];
}
