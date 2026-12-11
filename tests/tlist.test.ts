import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';

import { listTar } from '../src/tar.ts';
import { findDuplicates, parseArgs } from '../src/tlist.ts';

interface FileSpec {
  path: string;
  body: Buffer;
  type?: string;
}

function writeOctal(block: Buffer, start: number, length: number, value: number): void {
  const encoded = value.toString(8).padStart(length - 1, '0');
  block.write(encoded + String.fromCharCode(0), start, length, 'ascii');
}

function header(spec: FileSpec): Buffer {
  const block = Buffer.alloc(512, 0);
  block.write(spec.path, 0, 100, 'utf8');
  writeOctal(block, 100, 8, 0o644);
  writeOctal(block, 124, 12, spec.body.length);
  writeOctal(block, 136, 12, 0);
  block.write(spec.type ?? '0', 156, 1, 'utf8');
  block.write('ustar', 257, 5, 'utf8');
  block.write('00', 263, 2, 'utf8');
  block.write('        ', 148, 8, 'ascii');

  let total = 0;
  for (const byte of block) {
    total += byte;
  }
  writeOctal(block, 148, 8, total);
  return block;
}

function pad(body: Buffer): Buffer {
  const remainder = body.length % 512;
  return remainder === 0
    ? body
    : Buffer.concat([body, Buffer.alloc(512 - remainder)]);
}

function makeTar(specs: FileSpec[]): Buffer {
  const chunks: Buffer[] = [];
  for (const spec of specs) {
    chunks.push(header(spec));
    if (spec.body.length > 0) {
      chunks.push(pad(spec.body));
    }
  }
  chunks.push(Buffer.alloc(1024));
  return Buffer.concat(chunks);
}

test('lists regular file metadata', () => {
  const archive = makeTar([{ path: 'backup.sqlite', body: Buffer.from('data') }]);
  const entries = listTar(archive);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].path, 'backup.sqlite');
  assert.equal(entries[0].size, 4);
  assert.equal(entries[0].type, 'file');
  assert.equal(entries[0].mode, 0o644);
});

test('reads gzip archives', () => {
  const archive = gzipSync(makeTar([{ path: 'notes.jsonl', body: Buffer.from('{}\n') }]));
  const entries = listTar(archive);
  assert.equal(entries[0].path, 'notes.jsonl');
});

test('finds duplicate file paths with sizes', () => {
  const archive = makeTar([
    { path: 'backup.sqlite', body: Buffer.from('one') },
    { path: 'backup.sqlite', body: Buffer.from('two-two') },
    { path: 'notes.txt', body: Buffer.from('ok') },
  ]);
  const duplicates = findDuplicates(listTar(archive));
  assert.deepEqual(duplicates, [
    { path: 'backup.sqlite', count: 2, sizes: [3, 7] },
  ]);
});

test('parses dupes flag after archive', () => {
  assert.deepEqual(parseArgs(['bundle.tar.gz', '--dupes']), {
    archive: 'bundle.tar.gz',
    dupes: true,
    help: false,
    version: false,
  });
});
