import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Notice, Recap } from './compare.ts';

export const RECAP_DATA = 'app/domains/recaps/data/recaps.json';
export function loadArchive(root = process.cwd()): { recaps: Recap[], notices?: Notice[] } {
  const path = join(root, RECAP_DATA);
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : { recaps: [] };
}

export function loadRecaps(root = process.cwd()) {
  return loadArchive(root).recaps;
}
