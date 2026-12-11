# tarball-inspector

Inspect tarballs of SQLite backup bundles as JSON Lines. Each record carries the entry path, size, type, mode, and mtime; `--dupes` reports repeated file paths with their sizes.

```sh
node --experimental-strip-types src/tlist.ts bundle.tar.gz --dupes
```

The command exits 1 when duplicate file paths are present and 0 when the archive is clean. Gzip and plain tar archives are both accepted.

Plain tar files are read without decompression; `.gz` input is expanded in memory before headers are scanned.
