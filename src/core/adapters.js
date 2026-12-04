import { claudeAdapter } from '../adapters/claude/index.js';
import { WorkflowError } from './paths.js';
const registry = new Map([['claude',claudeAdapter]]);
export function getAdapter(id = 'claude') {if (!registry.has(id)) throw new WorkflowError(`Harness ${id} is not supported in v1.0.0; only claude is implemented`, 'UNSUPPORTED_HARNESS');return registry.get(id);}
export const availableAdapters = () => [...registry.keys()];
