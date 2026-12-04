import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { safePath, WorkflowError } from './paths.js';

export const hash = (data) => crypto.createHash('sha256').update(data).digest('hex');
export const hashFile = (file) => hash(fs.readFileSync(file));
export const now = () => new Date().toISOString();
export const stableJson = obj => JSON.stringify(obj, null, 2) + '\n';
export const exists = (file) => fs.existsSync(file);

export function atomicWrite(file, body, { mode = 0o644 } = {}) {
  fs.mkdirSync(path.dirname(file), { recursive:true });
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.${crypto.randomBytes(5).toString('hex')}.tmp`);
  try { fs.writeFileSync(tmp, body, { flag:'wx', mode }); fs.renameSync(tmp, file); }
  finally { if (exists(tmp)) fs.unlinkSync(tmp); }
}
export function writeInRoot(root, relative, data) {
  const dst = safePath(root, relative);
  // Check ancestors again just before writing; fail closed on symlinks.
  safePath(root, relative);
  atomicWrite(dst, data);
  return dst;
}
export function readJson(file, fallback = null) {
  if (!exists(file)) return fallback;
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (err) { throw new WorkflowError(`Invalid JSON: ${file}: ${err.message}`, 'INVALID_JSON'); }
}
export function backupFile(root, relative, label = 'backup') {
  const source = safePath(root, relative);
  if (!exists(source)) return null;
  const prefix = `.${new Date().toISOString().replace(/[:.]/g, '-')}-${crypto.randomBytes(4).toString('hex')}`;
  const backup = `.claude/helpful-workflow/backups/${label}/${relative}${prefix}`;
  writeInRoot(root, backup, fs.readFileSync(source));
  return backup;
}
export function validateSlug(s) {
  if (typeof s !== 'string' || !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(s) || s.length > 90) throw new WorkflowError('Change name must be lowercase kebab-case (max 90)', 'BAD_CHANGE_NAME');
  return s;
}
export function requireFile(root, relative) {
  const abs = safePath(root, relative);
  if (!exists(abs) || !fs.statSync(abs).isFile()) throw new WorkflowError(`Missing file: ${relative}`, 'MISSING_FILE');
  return abs;
}
