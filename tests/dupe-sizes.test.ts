import test from 'node:test';
import assert from 'node:assert/strict';

import { findDuplicates } from '../src/tlist.ts';
import type { TarEntry } from '../src/tar.ts';

test('duplicate summary keeps archive order', () => {
  const entries: TarEntry[] = [
    { path: 'backup.sqlite', size: 12, type: 'file', mode: 0o644, mtime: new Date(0) },
    { path: 'backup.sqlite', size: 24, type: 'file', mode: 0o644, mtime: new Date(0) },
    { path: 'notes.txt', size: 3, type: 'file', mode: 0o644, mtime: new Date(0) },
  ];

  assert.deepEqual(findDuplicates(entries), [
    { path: 'backup.sqlite', count: 2, sizes: [12, 24] },
  ]);
});
