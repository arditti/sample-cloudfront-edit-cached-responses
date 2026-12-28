// Installs and builds each app in frameworks/ into cdk.out/frameworks/<name>, ready to deploy. Usage: node scripts/build-frameworks.mjs [name...]
// `LOCAL=1` installs the Python packages for this computer instead of for Lambda.
import { execFile } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const root = path.join(import.meta.dirname, '..');
const names = process.argv.length > 2 ? process.argv.slice(2) : readdirSync(path.join(root, 'frameworks'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: '1', ASTRO_TELEMETRY_DISABLED: '1' };

async function build(name) {
  const source = path.join(root, 'frameworks', name), work = path.join(root, 'cdk.out/frameworks-build', name), out = path.join(root, 'cdk.out/frameworks', name);
  for (const dir of [work, out]) rmSync(dir, { recursive: true, force: true });
  mkdirSync(path.dirname(out), { recursive: true });
  cpSync(source, work, { recursive: true, filter: (f) => !/node_modules|__pycache__|\.next|\/dist/.test(path.relative(source, f)) });
  const options = { cwd: work, env, maxBuffer: 1e8 };
  if (existsSync(path.join(work, 'requirements.txt'))) {
    const platform = process.env.LOCAL ? [] : ['--platform', 'manylinux2014_aarch64', '--platform', 'manylinux_2_28_aarch64', '--python-version', '3.15', '--only-binary', ':all:'];
    await run('python3', ['-m', 'pip', 'install', '-q', '--disable-pip-version-check', '-r', 'requirements.txt', '--target', '.', ...platform], options);
  } else {
    await run('npm', ['ci', '--no-audit', '--no-fund'], options);
    if (name === 'nextjs') {
      await run('npx', ['next', 'build'], options);
      cpSync(path.join(work, 'index.js'), path.join(work, '.next/standalone/index.js'));
      return cpSync(path.join(work, '.next/standalone'), out, { recursive: true, verbatimSymlinks: true });
    }
    if (name === 'astro') await run('npx', ['astro', 'build'], options);
  }
  cpSync(work, out, { recursive: true, verbatimSymlinks: true });
}

await Promise.all(names.map(async (name) => {
  try { await build(name); console.log(`built ${name}`); } catch (error) { console.error(`${name}: ${error.stderr || error.stdout || error.message}`); process.exitCode = 1; }
}));
