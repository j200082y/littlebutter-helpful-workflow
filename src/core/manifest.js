import { readJson, writeInRoot, hashFile, now } from './io.js';
import { safePath, WorkflowError } from './paths.js';
import fs from 'node:fs';
export const MANIFEST_PATH = '.claude/helpful-workflow/manifest.json';
export const SCHEMA = 1;
export const VERSION = '1.0.0';
export function allowedManagedPath(rel) {
  return rel.startsWith('.claude/skills/') || rel.startsWith('.claude/workflows/') || rel==='.claude/helpful-workflow/CLAUDE.workflow.snippet.md';
}
export function loadManifest(root) {
  const m = readJson(safePath(root, MANIFEST_PATH));
  if (!m) return null;
  if (m.schema !== SCHEMA || !m.files || Array.isArray(m.files) || typeof m.files !== 'object') throw new WorkflowError('Manifest schema invalid; preserve files and inspect manually', 'BAD_MANIFEST');
  for (const [k,v] of Object.entries(m.files)) {
    safePath(root, k);
    if(!allowedManagedPath(k)) throw new WorkflowError(`Manifest claims repository-owned or unmanaged file: ${k}`, 'BAD_MANIFEST');
    if (!/^[a-f0-9]{64}$/.test(v)) throw new WorkflowError(`Invalid manifest checksum for ${k}`, 'BAD_MANIFEST');
  }
  return m;
}
export function saveManifest(root, obj) { writeInRoot(root, MANIFEST_PATH, JSON.stringify(obj, null, 2) + '\n'); }
export function newManifest(files = {}) {return {schema:SCHEMA, version:VERSION, adapters:['claude'], files, installedAt:now(), updatedAt:now()};}
export function inspectManifest(root, m) {
  if (!m) return {ok:false, issue:'Manifest missing', missing:[], modified:[], healthy:[]};
  const missing=[], modified=[], healthy=[];
  for (const [rel, expected] of Object.entries(m.files)) {
    const file = safePath(root, rel);
    if (!fs.existsSync(file)) missing.push(rel);
    else if (!fs.statSync(file).isFile() || hashFile(file) !== expected) modified.push(rel);
    else healthy.push(rel);
  }
  return {ok:missing.length===0 && modified.length===0, missing, modified, healthy};
}
