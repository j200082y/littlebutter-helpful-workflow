import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

export class WorkflowError extends Error {
  constructor(message, code = 'WORKFLOW_ERROR') { super(message); this.name = 'WorkflowError'; this.code = code; }
}

export function assertSafeRoot(root) {
  if (typeof root !== 'string' || !root.trim() || !path.isAbsolute(root)) throw new WorkflowError('Repository root must be an absolute path', 'INVALID_ROOT');
  const resolved = path.resolve(root);
  if (resolved.split(path.sep).includes('node_modules')) throw new WorkflowError('Refusing to install inside node_modules', 'INVALID_ROOT');
  const parsed = path.parse(resolved);
  if (resolved === parsed.root) throw new WorkflowError('Refusing filesystem root', 'INVALID_ROOT');
  let current = parsed.root;
  for (const part of resolved.slice(parsed.root.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    const st = fs.lstatSync(current, { throwIfNoEntry: false });
    if (!st) throw new WorkflowError(`Repository path does not exist: ${current}`, 'INVALID_ROOT');
    if (st.isSymbolicLink()) throw new WorkflowError(`Symlink repository root component: ${current}`, 'SYMLINK_ESCAPE');
    if (!st.isDirectory()) throw new WorkflowError(`Not a directory: ${current}`, 'INVALID_ROOT');
  }
  if (!fs.existsSync(path.join(resolved, 'package.json')) && !fs.existsSync(path.join(resolved, '.git')) && !fs.existsSync(path.join(resolved, 'pyproject.toml')) && !fs.existsSync(path.join(resolved, 'Cargo.toml')) && !fs.existsSync(path.join(resolved, 'go.mod')))
    throw new WorkflowError('Not a suitable repository/project root (requires manifest or .git)', 'INVALID_ROOT');
  return resolved;
}

export function safePath(root, relative, { allowRoot = false } = {}) {
  if (typeof relative !== 'string' || (!relative && !allowRoot) || path.isAbsolute(relative) || relative.includes('\\') || relative.includes('\0')) throw new WorkflowError(`Invalid relative path: ${relative}`, 'UNSAFE_PATH');
  const parts = relative.split('/');
  if (parts.some(x => x === '..' || x === '.' || x === '' || x === '.git' || x === 'node_modules')) throw new WorkflowError(`Unsafe path: ${relative}`, 'UNSAFE_PATH');
  const target = path.resolve(root, ...parts);
  if (!target.startsWith(root + path.sep)) throw new WorkflowError(`Path escape: ${relative}`, 'UNSAFE_PATH');
  let current = root;
  for (const part of parts) {
    current = path.join(current, part);
    const st = fs.lstatSync(current, { throwIfNoEntry: false });
    if (st?.isSymbolicLink()) throw new WorkflowError(`Symlink target or parent: ${current}`, 'SYMLINK_ESCAPE');
  }
  return target;
}

function projectCandidate(dir) {
  try { return assertSafeRoot(dir); } catch { return null; }
}
function nearestProject(start) {
  if (!start) return null;
  let dir = path.resolve(start);
  while (true) {
    if (!dir.split(path.sep).includes('node_modules')) {
      const candidate = projectCandidate(dir);
      if (candidate) return candidate;
    }
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}
export function resolveRepoRoot({ cwd = process.cwd(), env = process.env, explicitRoot } = {}) {
  // An explicitly selected root is never silently replaced by a different root.
  const override = explicitRoot || env.HELPFUL_WORKFLOW_ROOT;
  if (override) return assertSafeRoot(path.resolve(override));
  if (env.INIT_CWD) {
    const candidate = nearestProject(env.INIT_CWD);
    if (candidate) return candidate;
    throw new WorkflowError(`INIT_CWD was unsuitable: ${env.INIT_CWD}; use --root /path/to/repo`, 'INVALID_ROOT');
  }
  const probe = path.resolve(cwd);
  const git = spawnSync('git', ['-C', probe, 'rev-parse', '--show-toplevel'], {encoding:'utf8', timeout: 2000, windowsHide:true});
  if (git.status === 0 && git.stdout.trim()) {
    const candidate = projectCandidate(git.stdout.trim());
    if (candidate) return candidate;
  }
  const nearest = nearestProject(probe);
  if (nearest) return nearest;
  throw new WorkflowError('Could not locate a project. Run helpful-workflow install --root /absolute/repository', 'ROOT_NOT_FOUND');
}
