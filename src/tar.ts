import { gunzipSync } from 'node:zlib';

export type EntryType = 'file' | 'directory' | 'other';

export interface TarEntry {
  path: string;
  size: number;
  type: EntryType;
  mode: number;
  mtime: Date;
}

export class TarError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TarError';
  }
}

const BLOCK = 512;

function readText(block: Buffer, start: number, length: number): string {
  const field = block.subarray(start, start + length);
  const end = field.indexOf(0);
  return field.subarray(0, end === -1 ? field.length : end).toString('utf8');
}

function readOctal(block: Buffer, start: number, length: number): number {
  const value = readText(block, start, length).trim();
  if (value === '') {
    return 0;
  }
  if (!/^[0-7]+$/.test(value)) {
    throw new TarError(`invalid octal field: ${value}`);
  }
  return Number.parseInt(value, 8);
}

function headerChecksum(block: Buffer): number {
  let total = 0;
  for (let index = 0; index < BLOCK; index += 1) {
    total += index >= 148 && index < 156 ? 32 : block[index];
  }
  return total;
}

function isZeroBlock(block: Buffer): boolean {
  for (const byte of block) {
    if (byte !== 0) {
      return false;
    }
  }
  return true;
}

function entryType(flag: string): EntryType {
  if (flag === '5') {
    return 'directory';
  }
  if (flag === '0' || flag === '') {
    return 'file';
  }
  return 'other';
}

function parseHeader(header: Buffer): TarEntry {
  const expected = readOctal(header, 148, 8);
  const actual = headerChecksum(header);
  if (expected !== actual) {
    throw new TarError(`checksum mismatch: expected ${expected}, got ${actual}`);
  }

  const name = readText(header, 0, 100);
  const prefix = readText(header, 345, 155);
  const path = prefix ? `${prefix}/${name}` : name;
  if (path === '') {
    throw new TarError('entry has an empty path');
  }

  const flag = readText(header, 156, 1);
  return {
    path,
    size: readOctal(header, 124, 12),
    type: entryType(flag),
    mode: readOctal(header, 100, 8),
    mtime: new Date(readOctal(header, 136, 12) * 1000),
  };
}

export function listTar(input: Buffer): TarEntry[] {
  const buffer =
    input.length >= 2 && input[0] === 0x1f && input[1] === 0x8b
      ? gunzipSync(input)
      : input;
  const entries: TarEntry[] = [];
  let offset = 0;
  let zeroBlocks = 0;

  while (offset + BLOCK <= buffer.length) {
    const header = buffer.subarray(offset, offset + BLOCK);
    if (isZeroBlock(header)) {
      zeroBlocks += 1;
      offset += BLOCK;
      if (zeroBlocks >= 2) {
        break;
      }
      continue;
    }
    zeroBlocks = 0;

    const entry = parseHeader(header);
    const dataStart = offset + BLOCK;
    const dataEnd = dataStart + entry.size;
    if (dataEnd > buffer.length) {
      throw new TarError(`truncated entry: ${entry.path}`);
    }
    entries.push(entry);
    offset = dataStart + Math.ceil(entry.size / BLOCK) * BLOCK;
  }

  return entries;
}
