import { existsSync, lstatSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { writeSecurityResult } from './lib/security-result.mjs';

export const BLA_POLICY = Object.freeze({
  minimumChunkBytes: 32 * 1024,
  maximumChunkBytes: 128 * 1024,
  maximumAddedGzipBytes: 512 * 1024,
  maximumChunkAddedGzipBytes: 128 * 1024,
});

const targets = new Set(['web', 'marketing', 'desktop']);
const vendorChunk = /^(?:react-vendor|router|supabase|capacitor-vendor|notification-vendor|mui|charts|pdf|ui-vendor|visual-vendor|app-i18n|pannellum)(?:-|\.)/;

export function trialSettings(env = process.env) {
  if (env.BLA_HARDEN !== '1') return null;
  const target = env.BLA_TARGET || 'web';
  const intensity = env.BLA_INTENSITY || 'stealth';
  if (!targets.has(target)) throw new Error('BLA_TARGET must be web, marketing or desktop.');
  if (!['stealth', 'balanced'].includes(intensity)) throw new Error('BLA_INTENSITY must be stealth or balanced.');
  return { target, intensity, outDir: `.bla-release/${target}` };
}

export function assertTrialDirectory(root, target) {
  if (!targets.has(target)) throw new Error('Invalid BLA trial target.');
  const canonicalRoot = realpathSync(root);
  const directory = path.resolve(canonicalRoot, '.bla-release', target);
  for (const candidate of [path.join(canonicalRoot, '.bla-release'), directory]) {
    if (existsSync(candidate) && (lstatSync(candidate).isSymbolicLink() || realpathSync(candidate) !== candidate)) {
      throw new Error('BLA output must be a local directory, without links or junctions.');
    }
  }
  return directory;
}

export function chunkExclusion(code, chunk) {
  if (!chunk.fileName.endsWith('.js')) return 'non-javascript';
  if (vendorChunk.test(path.posix.basename(chunk.fileName))) return 'shared-library';
  const modules = chunk.moduleIds || Object.keys(chunk.modules || {});
  const appModules = modules.map(id => id.replaceAll('\\', '/')).filter(id => id.includes('/src/') && !id.includes('/node_modules/'));
  if (!appModules.length) return 'third-party';
  if (appModules.every(id => id.includes('/i18n/'))) return 'translations';
  if (modules.some(id => id.replaceAll('\\', '/').includes('/node_modules/'))) return 'mixed-dependencies';
  if (Buffer.byteLength(code) < BLA_POLICY.minimumChunkBytes) return 'small-chunk';
  if (Buffer.byteLength(code) > BLA_POLICY.maximumChunkBytes) return 'large-chunk';
  return null;
}

export async function shieldChunk(code, fileName, intensity = 'stealth') {
  const { transformJavaScriptWithBlaShield } = await import('bla-agents');
  return transformJavaScriptWithBlaShield(code, {
    filename: fileName,
    sourceType: 'module',
    loader: 'js',
    intensity,
    seed: `baytmiftah-bla-v1:${intensity}:${fileName}`,
    enableRuntimeShield: false,
    llmDirectives: false,
    selfSeal: false,
  }).code;
}

export function assertSizeBudget(chunks) {
  const addedGzipBytes = chunks.reduce((total, item) => total + Math.max(0, item.gzipBytes - item.originalGzipBytes), 0);
  if (chunks.some(item => item.gzipBytes - item.originalGzipBytes > BLA_POLICY.maximumChunkAddedGzipBytes)) {
    throw new Error('BLA trial exceeds the 128 KiB added gzip limit for one chunk.');
  }
  if (addedGzipBytes > BLA_POLICY.maximumAddedGzipBytes) {
    throw new Error('BLA trial exceeds the 512 KiB total added gzip limit.');
  }
  return addedGzipBytes;
}

/** @returns {import('vite').Plugin | false} */
export function blaReleasePlugin(env = process.env) {
  const settings = trialSettings(env);
  if (!settings) return false;
  let root;
  const protectedChunks = new Map();
  const skipped = new Map();
  return {
    name: 'baytmiftah-bla-trial',
    apply: 'build',
    enforce: 'post',
    config() {
      return { build: { outDir: settings.outDir, sourcemap: false } };
    },
    configResolved(config) {
      root = realpathSync(config.root);
      if (path.resolve(root, config.build.outDir) !== assertTrialDirectory(root, settings.target) || config.build.sourcemap) {
        throw new Error('BLA builds must use the isolated trial directory with source maps disabled.');
      }
    },
    buildStart() {
      protectedChunks.clear();
      skipped.clear();
    },
    generateBundle(outputOptions) {
      if (outputOptions.file || path.resolve(outputOptions.dir || '') !== assertTrialDirectory(root, settings.target)) {
        throw new Error('BLA output cannot leave the isolated trial directory.');
      }
    },
    renderChunk: {
      order: 'post',
      async handler(code, chunk, outputOptions) {
        if (outputOptions.sourcemap || outputOptions.format !== 'es') throw new Error('BLA trials require ESM output without source maps.');
        const reason = chunkExclusion(code, chunk);
        if (reason) {
          skipped.set(chunk.fileName, reason);
          return null;
        }
        const transformed = await shieldChunk(code, chunk.fileName, settings.intensity);
        protectedChunks.set(chunk.fileName, {
          originalBytes: Buffer.byteLength(code),
          originalGzipBytes: gzipSync(code).length,
        });
        // Break the original mapping chain even if another plugin requests maps.
        return { code: transformed, map: { mappings: '' } };
      },
    },
    writeBundle(_outputOptions, bundle) {
      const chunks = [];
      let totalBytes = 0;
      let totalGzipBytes = 0;
      for (const item of Object.values(bundle)) {
        if (item.type !== 'chunk') continue;
        const bytes = Buffer.byteLength(item.code);
        const gzipBytes = gzipSync(item.code).length;
        totalBytes += bytes;
        totalGzipBytes += gzipBytes;
        const original = protectedChunks.get(item.preliminaryFileName || item.fileName);
        if (original) chunks.push({ file: item.fileName, ...original, bytes, gzipBytes });
      }
      if (!chunks.length) throw new Error('BLA trial did not protect any eligible app chunks.');
      const addedGzipBytes = chunks.reduce((total, item) => total + Math.max(0, item.gzipBytes - item.originalGzipBytes), 0);
      writeSecurityResult(path.join(root, 'security-results'), `bla-${settings.target}`, 'UNVERIFIED', {
        tool: 'bla-agents@3.6.1',
        target: settings.target,
        intensity: settings.intensity,
        scope: 'First-party app JavaScript chunks from 32 to 128 KiB; libraries, mixed dependencies, translations and other sizes excluded.',
        runtimeEquivalence: 'not-tested',
        policy: BLA_POLICY,
        totalBytes,
        totalGzipBytes,
        addedGzipBytes,
        protectedChunks: chunks,
        excludedChunks: [...skipped].map(([file, reason]) => ({ file, reason })),
      });
      assertSizeBudget(chunks);
      console.log(`[BLA trial] ${chunks.length} chunks transformed; ${(addedGzipBytes / 1024).toFixed(1)} KiB added gzip. Runtime review still required.`);
    },
  };
}
