import { afterEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { assertSizeBudget, assertTrialDirectory, BLA_POLICY, blaReleasePlugin, chunkExclusion, shieldChunk, trialSettings } from './bla-release.mjs';
import { inspectTrialExposure } from './bla-exposure.mjs';

const temporaryDirectories = [];
function fixture() {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'baytmiftah-bla-test-'));
  temporaryDirectories.push(directory);
  return directory;
}
afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    if (!path.resolve(directory).startsWith(path.resolve(os.tmpdir()) + path.sep)) throw new Error('Unexpected fixture path.');
    rmSync(directory, { recursive: true, force: true });
  }
});

describe('BLA trial guardrails', () => {
  it('leaves normal builds untouched and validates opt-in settings', () => {
    expect(blaReleasePlugin({})).toBe(false);
    expect(trialSettings({ BLA_HARDEN: 'true' })).toBeNull();
    expect(trialSettings({ BLA_HARDEN: '1', BLA_TARGET: 'desktop' })).toEqual({ target: 'desktop', intensity: 'stealth', outDir: '.bla-release/desktop' });
    expect(() => trialSettings({ BLA_HARDEN: '1', BLA_TARGET: '../dist' })).toThrow();
    expect(() => trialSettings({ BLA_HARDEN: '1', BLA_INTENSITY: 'bankrupt' })).toThrow();
  });

  it('refuses to overwrite normal builds or emit source maps', () => {
    const root = fixture();
    const plugin = blaReleasePlugin({ BLA_HARDEN: '1' });
    expect(assertTrialDirectory(root, 'web')).toBe(path.join(root, '.bla-release/web'));
    expect(() => assertTrialDirectory(root, '..')).toThrow();
    expect(() => plugin.configResolved({ root, build: { outDir: 'dist', sourcemap: false } })).toThrow();
    expect(() => plugin.configResolved({ root, build: { outDir: '.bla-release/web', sourcemap: true } })).toThrow();
    expect(() => plugin.configResolved({ root, build: { outDir: '.bla-release/web', sourcemap: false } })).not.toThrow();
  });

  it('excludes libraries, translations and small app chunks', async () => {
    const code = 'x'.repeat(BLA_POLICY.minimumChunkBytes);
    const app = { fileName: 'assets/Dashboard-abc.js', moduleIds: ['/project/src/app/Dashboard.tsx'] };
    expect(chunkExclusion(code, app)).toBeNull();
    expect(chunkExclusion(code, { ...app, fileName: 'assets/react-vendor-abc.js' })).toBe('shared-library');
    expect(chunkExclusion(code, { ...app, moduleIds: ['/project/node_modules/widget/src/index.js'] })).toBe('third-party');
    expect(chunkExclusion(code, { ...app, moduleIds: ['C:\\project\\src\\app\\i18n\\locales\\fr.ts'] })).toBe('translations');
    expect(chunkExclusion(code, { ...app, moduleIds: [...app.moduleIds, '/project/node_modules/widget/index.js'] })).toBe('mixed-dependencies');
    expect(chunkExclusion('export const x=1;', app)).toBe('small-chunk');
    expect(chunkExclusion('x'.repeat(BLA_POLICY.maximumChunkBytes + 1), app)).toBe('large-chunk');
    const plugin = blaReleasePlugin({ BLA_HARDEN: '1' });
    expect(await plugin.renderChunk.handler(code, { ...app, fileName: 'assets/router-abc.js' }, { format: 'es' })).toBeNull();
  });

  it('rejects linked output directories before a build can empty them', () => {
    const root = fixture();
    const elsewhere = fixture();
    const link = path.join(root, '.bla-release');
    symlinkSync(elsewhere, link, 'junction');
    try {
      expect(() => assertTrialDirectory(root, 'web')).toThrow('links or junctions');
    } finally {
      unlinkSync(link);
    }
  });

  it('fails rather than silently shipping a failed transform', async () => {
    const plugin = blaReleasePlugin({ BLA_HARDEN: '1' });
    const chunk = { fileName: 'assets/Dashboard-abc.js', moduleIds: ['/project/src/app/Dashboard.tsx'] };
    const invalid = 'export const = ; /*' + 'x'.repeat(BLA_POLICY.minimumChunkBytes) + '*/';
    await expect(plugin.renderChunk.handler(invalid, chunk, { format: 'es' })).rejects.toThrow();
    await expect(plugin.renderChunk.handler('', chunk, { format: 'es', sourcemap: true })).rejects.toThrow();
  });

  it('rejects excessive download growth', () => {
    expect(assertSizeBudget([{ originalGzipBytes: 100, gzipBytes: 1100 }])).toBe(1000);
    expect(() => assertSizeBudget([{ originalGzipBytes: 0, gzipBytes: BLA_POLICY.maximumChunkAddedGzipBytes + 1 }])).toThrow('one chunk');
    expect(() => assertSizeBudget(Array.from({ length: 5 }, () => ({ originalGzipBytes: 0, gzipBytes: BLA_POLICY.maximumChunkAddedGzipBytes })))).toThrow('total');
  });

  it('executes transformed ESM with matching imports, live exports, classes and errors', async () => {
    const directory = fixture();
    writeFileSync(path.join(directory, 'dependency.mjs'), 'export const offset=7;');
    const source = `import { offset } from './dependency.mjs';
      export let count=0;
      export function increment({ amount=1 }={}) { count+=amount; return count+offset; }
      export class Ledger { #value=3; total(n=2) { return this.#value*n; } }
      export async function read() { return await Promise.resolve(count); }
      export function reject() { throw new TypeError('fixture failure'); }
      export default { label:'BaytMiftah', sum:(a,b)=>a+b };`;
    const hardened = await shieldChunk(source, 'fixture.mjs');
    expect(hardened).not.toBe(source);
    for (const [name, code] of [['original', source], ['hardened', hardened]]) writeFileSync(path.join(directory, `${name}.mjs`), code);
    const run = name => {
      const url = pathToFileURL(path.join(directory, `${name}.mjs`)).href;
      const result = spawnSync(process.execPath, ['--input-type=module'], { encoding: 'utf8', timeout: 15000, input: `
        import * as m from ${JSON.stringify(url)};
        const first=m.increment(); const second=m.increment({amount:4});
        let error; try { m.reject(); } catch(e) { error=[e.name,e.message]; }
        console.log(JSON.stringify({first,second,count:m.count,read:await m.read(),total:new m.Ledger().total(),label:m.default.label,sum:m.default.sum(2,3),error}));` });
      expect(result.status, result.stderr).toBe(0);
      return JSON.parse(result.stdout.trim());
    };
    expect(run('hardened')).toEqual(run('original'));
    expect(run('original')).toEqual({ first: 8, second: 12, count: 5, read: 5, total: 6, label: 'BaytMiftah', sum: 5, error: ['TypeError', 'fixture failure'] });
  });

  it('detects embedded source and does not pass incomplete exposure scans', () => {
    const directory = fixture();
    writeFileSync(path.join(directory, 'app.js'), 'export const x=1;');
    expect(inspectTrialExposure(directory).passed).toBe(true);
    writeFileSync(path.join(directory, 'app.js.map'), JSON.stringify({ version: 3, sources: ['private.ts'], sourcesContent: ['const privateValue=1;'], names: [], mappings: '' }));
    const exposed = inspectTrialExposure(directory);
    expect(exposed.passed).toBe(false);
    expect(exposed.findings.some(finding => finding.kind === 'embedded-source-text')).toBe(true);
    expect(JSON.stringify(exposed)).not.toContain('privateValue');
    expect(inspectTrialExposure(directory, { maxTotalBytes: 1 }).passed).toBe(false);
    mkdirSync(path.join(directory, 'more'));
    expect(inspectTrialExposure(directory, { maxFiles: 1 }).passed).toBe(false);
  });
});
