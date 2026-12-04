import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hash, hashFile, writeInRoot, backupFile, now, readJson } from './io.js';
import { safePath, WorkflowError } from './paths.js';
import { loadManifest, saveManifest, newManifest, inspectManifest, VERSION, allowedManagedPath } from './manifest.js';
const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PAYLOAD = path.join(PACKAGE_ROOT, 'payload/harnesses/claude');

export function managedAssets() {
  const result = new Map();
  function walk(dir, parts) {
    for (const item of fs.readdirSync(dir, {withFileTypes:true})) {
      if (item.isSymbolicLink()) throw new WorkflowError('Packaged payload cannot contain symlinks', 'BAD_PAYLOAD');
      if (item.isDirectory()) walk(path.join(dir,item.name), [...parts,item.name]);
      else if (item.isFile()) {
        const rel = [...parts,item.name].join('/');
        const dest = rel.startsWith('skills/') ? `.claude/${rel}` : rel.startsWith('workflows/') ? `.claude/${rel}` : `.claude/helpful-workflow/${rel}`;
        result.set(dest, fs.readFileSync(path.join(dir,item.name)));
      }
    }
  }
  walk(PAYLOAD, []);
  return result;
}
function legacyRecords(root,assets) {
  const legacy = readJson(safePath(root,'.claude/feature-workflow/manifest.json'));
  if(!legacy?.files || typeof legacy.files !== 'object' || Array.isArray(legacy.files)) return null;
  const files={},preserved=[];
  for(const [rel,checksum] of Object.entries(legacy.files)){
    // Migrate only explicit *old name* artifacts or paths this new package installs.
    // Never trust an old manifest to claim arbitrary application/CLAUDE.md files.
    const known = assets.has(rel) || (
      (rel.startsWith('.claude/skills/') || rel.startsWith('.claude/commands/') || rel.startsWith('.claude/workflows/'))
      && /(^|\/)(?:init-|continue-|kickoff-)?feature-workflow(?:[/.\-]|$)/.test(rel)
    );
    if(!known || !/^[a-f0-9]{64}$/.test(checksum)) {preserved.push(rel);continue;}
    let file;try{file=safePath(root,rel);}catch{preserved.push(rel);continue;}
    if(fs.existsSync(file) && fs.statSync(file).isFile() && hashFile(file)===checksum) files[rel]=checksum;
    else preserved.push(rel);
  }
  return {files,preserved,manifest:'.claude/feature-workflow/manifest.json'};
}
export function installAssets(root, { force = false } = {}) {
  const previous = loadManifest(root);
  const assets = managedAssets();
  const legacy = previous?null:legacyRecords(root,assets);
  const current = previous || (legacy ? {schema:1,version:'legacy',files:legacy.files} : null);
  // Reject pre-existing symlink escapes for *all* target paths before the first write.
  for (const rel of new Set([...assets.keys(),...Object.keys(current?.files || {})])) safePath(root,rel);
  const records = {...(current?.files || {})};
  const installed=[], updated=[], unchanged=[], conflicts=[], retired=[], backups=[];
  for (const [rel, body] of assets) {
    const dst = safePath(root, rel);
    const incoming = hash(body);
    if (fs.existsSync(dst)) {
      if (!fs.statSync(dst).isFile()) {conflicts.push(rel); continue;}
      const found = hashFile(dst);
      if (found === incoming) {records[rel] = incoming; unchanged.push(rel); continue;}
      const owned = current?.files?.[rel] === found;
      if (!owned && !force) {conflicts.push(rel); continue;}
      if (!owned) { backups.push(backupFile(root, rel, 'overrides')); }
      writeInRoot(root,rel,body);
      records[rel] = incoming;
      updated.push(rel);
    } else {
      writeInRoot(root,rel,body);
      records[rel] = incoming;
      installed.push(rel);
    }
  }
  // Only retire assets when the old checksum still matches; never remove user edits.
  for (const [rel, checksum] of Object.entries(current?.files || {})) {
    if (assets.has(rel)) continue;
    const target = safePath(root,rel);
    if (fs.existsSync(target) && fs.statSync(target).isFile() && hashFile(target) === checksum) {
      fs.unlinkSync(target); retired.push(rel);
    } else if (fs.existsSync(target)) conflicts.push(rel);
    delete records[rel];
  }
  const m = {...(previous || newManifest()), schema:1, version:VERSION, adapters:['claude'], files:records, updatedAt:now()};
  saveManifest(root,m);
  if(legacy) writeInRoot(root,'.claude/helpful-workflow/legacy-migration.json',JSON.stringify({at:now(),source:legacy.manifest,retired,updated,preserved:[...legacy.preserved,...conflicts]},null,2)+'\n');
  const verify = inspectManifest(root, m);
  return {installed, updated, unchanged, conflicts, retired, backups, legacyMigration:legacy?{retired,preserved:legacy.preserved}:null, verified:verify.ok, manifest:'.claude/helpful-workflow/manifest.json', inspection:verify};
}
export function removeAssets(root) {
  const m = loadManifest(root);
  if (!m) return {removed:[], preserved:[], status:'No managed manifest'};
  const removed=[], preserved=[];
  for (const [rel, expected] of Object.entries(m.files)) {
    const file = safePath(root,rel);
    if (!fs.existsSync(file)) continue;
    if (fs.statSync(file).isFile() && hashFile(file) === expected) {fs.unlinkSync(file);removed.push(rel);}
    else preserved.push(rel);
  }
  // Do not touch repository-owned files or backup history.
  const manifest = safePath(root, '.claude/helpful-workflow/manifest.json');
  fs.unlinkSync(manifest);
  return {removed,preserved,status:'Uninstalled managed assets; preserved user edits and backups'};
}
