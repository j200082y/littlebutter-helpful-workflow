import { resolveRepoRoot } from './paths.js';
import { installAssets, removeAssets } from './file-manager.js';
import { loadManifest, inspectManifest } from './manifest.js';
export function install(context = {}) { const root = resolveRepoRoot(context); return {root,...installAssets(root,{force: context.force || false})}; }
export function repair(context = {}) {return install(context);}
export function uninstall(context = {}) {const root = resolveRepoRoot(context); return {root,...removeAssets(root)};}
export function status(context = {}) { const root = resolveRepoRoot(context); const manifest = loadManifest(root); return {root,version:manifest?.version || null,...inspectManifest(root,manifest)}; }
