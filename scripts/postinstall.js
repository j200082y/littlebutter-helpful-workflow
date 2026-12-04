import {install} from '../src/core/installer.js';
// This postinstall copies package assets only; no network, subprocess, framework or agent invocation.
try {
  const result=install();
  console.log(`[helpful-workflow] Installed ${result.installed.length}, updated ${result.updated.length}; ${result.conflicts.length} protected conflicts. Use npx helpful-workflow doctor.`);
  if(result.conflicts.length)console.warn('[helpful-workflow] Existing manually changed files preserved; see status/repair.');
}catch(err){
  // Installing the npm dependency should not corrupt a repository or launch an interactive prompt.
  console.warn(`[helpful-workflow] Auto-install skipped safely: ${err.message}`);
  console.warn('[helpful-workflow] From your project root, run: npx helpful-workflow install --harness claude');
}
