import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { listTar, TarError, type TarEntry } from './tar.ts';

export interface CliOptions {
  archive: string;
  dupes: boolean;
  help: boolean;
  version: boolean;
}

export interface DuplicatePath {
  path: string;
  count: number;
  sizes: number[];
}

const USAGE = `usage: tlist <archive.tar[.gz]> [--dupes]
       tlist --help
       tlist --version
`;

export function parseArgs(argv: string[]): CliOptions {
  let archive = '';
  let dupes = false;
  let help = false;
  let version = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--dupes') {
      dupes = true;
    } else if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (arg === '--version') {
      version = true;
    } else if (arg.startsWith('-')) {
      throw new Error(`unknown option: ${arg}`);
    } else if (archive === '') {
      archive = arg;
    } else {
      throw new Error('only one archive may be supplied');
    }
  }

  return { archive, dupes, help, version };
}

export function findDuplicates(entries: TarEntry[]): DuplicatePath[] {
  const groups = new Map<string, number[]>();
  for (const entry of entries) {
    if (entry.type !== 'file') {
      continue;
    }
    const sizes = groups.get(entry.path) ?? [];
    sizes.push(entry.size);
    groups.set(entry.path, sizes);
  }

  const duplicates: DuplicatePath[] = [];
  for (const [path, sizes] of groups) {
    if (sizes.length > 1) {
      duplicates.push({ path, count: sizes.length, sizes });
    }
  }
  duplicates.sort((left, right) => left.path.localeCompare(right.path));
  return duplicates;
}

function renderEntry(entry: TarEntry): string {
  return JSON.stringify({
    path: entry.path,
    size: entry.size,
    type: entry.type,
    mode: entry.mode.toString(8).padStart(4, '0'),
    mtime: entry.mtime.toISOString(),
  });
}

export function run(argv: string[]): number {
  let options: CliOptions;
  try {
    options = parseArgs(argv);
  } catch (error) {
    process.stderr.write(`${(error as Error).message}\n${USAGE}`);
    return 2;
  }

  if (options.help) {
    process.stdout.write(USAGE);
    return 0;
  }
  if (options.version) {
    process.stdout.write('tlist 0.1.0\n');
    return 0;
  }
  if (options.archive === '') {
    process.stderr.write(USAGE);
    return 2;
  }

  let entries: TarEntry[];
  try {
    entries = listTar(readFileSync(resolve(options.archive)));
  } catch (error) {
    if (error instanceof TarError || error instanceof Error) {
      process.stderr.write(`tlist: ${error.message}\n`);
    } else {
      process.stderr.write('tlist: could not read archive\n');
    }
    return 2;
  }

  if (options.dupes) {
    const duplicates = findDuplicates(entries);
    for (const duplicate of duplicates) {
      process.stdout.write(`${JSON.stringify(duplicate)}\n`);
    }
    return duplicates.length > 0 ? 1 : 0;
  }

  for (const entry of entries) {
    process.stdout.write(`${renderEntry(entry)}\n`);
  }
  return 0;
}

const entrypoint = process.argv[1];
if (entrypoint && import.meta.url === pathToFileURL(entrypoint).href) {
  process.exitCode = run(process.argv.slice(2));
}
