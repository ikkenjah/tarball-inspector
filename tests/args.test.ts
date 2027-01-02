import test from 'node:test';
import assert from 'node:assert/strict';

import { parseArgs } from '../src/tlist.ts';

test('help and version flags parse without archive', () => {
  assert.deepEqual(parseArgs(['--help']), {
    archive: '',
    dupes: false,
    help: true,
    version: false,
  });
  assert.deepEqual(parseArgs(['--version']), {
    archive: '',
    dupes: false,
    help: false,
    version: true,
  });
});

test('unknown option is rejected', () => {
  assert.throws(() => parseArgs(['--wat']), /unknown option/);
});
