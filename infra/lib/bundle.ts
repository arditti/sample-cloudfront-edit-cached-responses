import { cpSync } from 'node:fs';
import * as path from 'node:path';
import { buildSync } from 'esbuild';

const REWRITER = 'node_modules/html-rewriter-wasm';

/** Bundles `src/<name>/index.mjs` and its dependencies into one file, and returns the folder it is in. */
export function bundle(name: string): string {
  const root = path.join(__dirname, '../..');
  const outdir = path.join(root, 'cdk.out/bundles', name);
  buildSync({
    entryPoints: [path.join(root, 'src', name, 'index.mjs')], outfile: path.join(outdir, 'index.js'),
    bundle: true, minify: true, platform: 'node', target: 'node24', format: 'cjs', logLevel: 'error', external: ['html-rewriter-wasm'],
  });
  // It loads its WebAssembly and another file at run time, so it is copied as it is.
  cpSync(path.join(root, REWRITER), path.join(outdir, REWRITER), { recursive: true });
  return outdir;
}
