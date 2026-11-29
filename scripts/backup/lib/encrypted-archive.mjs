import fs from 'node:fs';
import crypto from 'node:crypto';
import { pipeline } from 'node:stream/promises';

const MAGIC = Buffer.from('BAYTMIFTAH-BACKUP-1\n');
function keyBytes(key) {
  if (!/^[a-f0-9]{64}$/i.test(key || '')) throw new Error('A 32-byte hexadecimal backup encryption key is required');
  return Buffer.from(key, 'hex');
}
export async function encryptArchive(input, output, key) {
  const iv = crypto.randomBytes(12);
  const header = Buffer.concat([MAGIC, iv]);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyBytes(key), iv);
  cipher.setAAD(header);
  const stream = fs.createWriteStream(output, { flags: 'wx', mode: 0o600 });
  stream.write(header);
  await pipeline(fs.createReadStream(input), cipher, stream);
  fs.appendFileSync(output, cipher.getAuthTag());
  return { algorithm: 'AES-256-GCM', bytes: fs.statSync(output).size, sha256: await archiveHash(output) };
}
export async function decryptArchive(input, output, key) {
  const file = fs.openSync(input, 'r');
  const size = fs.fstatSync(file).size;
  const header = Buffer.alloc(MAGIC.length + 12);
  const tag = Buffer.alloc(16);
  try {
    if (size < header.length + tag.length) throw new Error('Truncated encrypted backup');
    fs.readSync(file, header, 0, header.length, 0);
    fs.readSync(file, tag, 0, tag.length, size - tag.length);
  } finally { fs.closeSync(file); }
  if (!header.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error('Unsupported encrypted backup format');
  const decipher = crypto.createDecipheriv('aes-256-gcm', keyBytes(key), header.subarray(MAGIC.length));
  decipher.setAAD(header);
  decipher.setAuthTag(tag);
  // Partial output is never considered restored until authentication completes.
  await pipeline(fs.createReadStream(input, { start: header.length, end: size - 17 }), decipher, fs.createWriteStream(output, { flags: 'wx', mode: 0o600 }));
  return { verified: true, sha256: await archiveHash(output) };
}
export async function archiveHash(file) {
  const hash = crypto.createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}
