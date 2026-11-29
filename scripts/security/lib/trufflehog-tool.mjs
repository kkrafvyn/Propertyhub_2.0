import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

export const TRUFFLEHOG_VERSION = '3.100.1';
export const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const checksums = {
  darwin_amd64: '928cb350c72861077e1e05cca1570513418c54ad22a4fd61141f9fc97634c62f',
  darwin_arm64: 'baf7600403c029adcaabbc7efd262c5e26b7c654fb88d7334eb56682aaa2f000',
  linux_amd64: 'b2460688116f29ce33f1afe16d14fef3fa3db928e74ba55a6c9fed392c60ad69',
  linux_arm64: '017b4f2124199c164579caff85c07839be1c79f6e5908b0f1dd3bccc775c6452',
  windows_amd64: 'c09bf4660d3d38adb270932bb5cd58ee572867b315cf70dccfe3d217654016ea',
  windows_arm64: 'cc7014d631b900836db8fc0892aa4dd4dc5a8674240ecc50185d740948935ed4',
};

export function trufflehogAsset(platform = process.platform, arch = process.arch) {
  const key = `${platform === 'win32' ? 'windows' : platform}_${arch === 'x64' ? 'amd64' : arch}`;
  if (!checksums[key]) throw new Error('Unsupported TruffleHog platform.');
  return { key, name: `trufflehog_${TRUFFLEHOG_VERSION}_${key}.tar.gz`, sha256: checksums[key], executable: platform === 'win32' ? 'trufflehog.exe' : 'trufflehog' };
}

export function verifyArchive(bytes, expected) {
  if (createHash('sha256').update(bytes).digest('hex') !== expected) throw new Error('TruffleHog archive checksum mismatch.');
}

export function trufflehogBinary() {
  const asset = trufflehogAsset();
  return path.join(PROJECT_ROOT, '.cache/security-tools/trufflehog', TRUFFLEHOG_VERSION, asset.key, asset.executable);
}

export async function installTrufflehog() {
  const asset = trufflehogAsset();
  const binary = trufflehogBinary();
  const directory = path.dirname(binary);
  mkdirSync(directory, { recursive: true });
  const archive = path.join(directory, asset.name);
  if (!existsSync(archive)) {
    const url = `https://github.com/trufflesecurity/trufflehog/releases/download/v${TRUFFLEHOG_VERSION}/${asset.name}`;
    const response = await fetch(url, { signal: AbortSignal.timeout(120000) });
    if (!response.ok) throw new Error(`TruffleHog download failed (HTTP ${response.status}).`);
    const bytes = Buffer.from(await response.arrayBuffer());
    verifyArchive(bytes, asset.sha256);
    writeFileSync(archive, bytes);
  }
  verifyArchive(readFileSync(archive), asset.sha256);
  const extracted = spawnSync('tar', ['-xzf', archive, '-C', directory, asset.executable], { encoding: 'utf8' });
  if (extracted.status !== 0 || !existsSync(binary)) throw new Error('Could not extract the verified TruffleHog binary.');
  if (process.platform !== 'win32') chmodSync(binary, 0o755);
  const version = spawnSync(binary, ['--version'], { encoding: 'utf8' });
  if (version.status !== 0 || !(version.stdout + version.stderr).includes(TRUFFLEHOG_VERSION)) throw new Error('TruffleHog version verification failed.');
  console.log(`TruffleHog ${TRUFFLEHOG_VERSION} installed; release checksum verified.`);
  return binary;
}
