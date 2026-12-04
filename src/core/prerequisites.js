import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { hashFile, readJson, writeInRoot, now } from './io.js';
import { safePath, WorkflowError } from './paths.js';
import { loadManifest, inspectManifest } from './manifest.js';

const requiredCapabilities = {
  openspec: [['openspec-propose','opsx-propose'],['openspec-archive-change','openspec-sync-specs','opsx-archive']],
  superpowers: [['test-driven-development'], ['subagent-driven-development','executing-plans']]
};
const recognizedSkills = /^(openspec|opsx|test-driven-development|subagent-driven-development|executing-plans|agentic-qe|aqe)/i;
function commandAvailable(command) {
  const r = spawnSync(process.platform === 'win32' ? 'where' : 'which',[command],{encoding:'utf8',timeout:2000,windowsHide:true});
  return r.status===0;
}
function scanSkills(base, maxDepth=6, maxNodes=4000) {
  if (!base || !fs.existsSync(base)) return [];
  const found=[];
  const todo=[[base,0]];
  let visited=0;
  while(todo.length && visited++ < maxNodes) {
    const [dir,depth] = todo.pop();
    let items;
    try { items=fs.readdirSync(dir,{withFileTypes:true}); } catch {continue;}
    const md=items.find(x=>x.isFile() && x.name==='SKILL.md');
    if(md && recognizedSkills.test(path.basename(dir))) found.push({name:path.basename(dir).toLowerCase(),path:path.join(dir,'SKILL.md')});
    if(depth >= maxDepth) continue;
    for(const item of items) {
      if(!item.isDirectory() || item.isSymbolicLink() || item.name==='node_modules' || item.name==='.git') continue;
      todo.push([path.join(dir,item.name),depth+1]);
    }
  }
  return found;
}
export function discoverCapabilities(root, extraPaths=[]) {
  const dirs=[path.join(root,'.claude','skills'),path.join(root,'.agents','skills'),path.join(os.homedir(),'.claude','skills'),path.join(os.homedir(),'.agents','skills'),path.join(os.homedir(),'.claude','plugins','cache'),...extraPaths];
  const skills = dirs.flatMap(dir=>scanSkills(dir,dir.includes('plugins')?8:3));
  return [...new Map(skills.map(x=>[x.path,x])).values()];
}
function hasCapability(skills,names) {return skills.some(s=>names.some(name=>s.name===name || s.name.endsWith('/'+name)));}
export function assessPrerequisites(root, evidence = {}) {
  const failures=[],warnings=[],checks=[];
  const check=(name,ok,detail,remediation,mandatory=true)=>{
    const entry={name,ok,mandatory,detail,remediation};checks.push(entry);
    if(!ok) (mandatory?failures:warnings).push(entry);
  };
  check('Node.js', Number(process.versions.node.split('.')[0])>=20,process.version,'Install Node.js >=20');
  let assets={ok:false,missing:[],modified:[],healthy:[]},assetIssue=null;
  try {assets=inspectManifest(root,loadManifest(root));} catch(err){assetIssue=err.message;}
  check('Workflow assets',assets.ok,assetIssue || (assets.ok?`${assets.healthy.length} managed files verified`:`Missing: ${assets.missing.join(', ')}; changed: ${assets.modified.join(', ')}`),'Run npx helpful-workflow repair (preserve any customizations)');
  let pkgOk=false;
  try {const p=readJson(path.join(root,'package.json'));pkgOk=Boolean(p?.name && typeof p.name==='string');} catch {}
  // A non-Node repository can use any of the supported project manifests.
  const other= ['pyproject.toml','Cargo.toml','go.mod'].some(x=>fs.existsSync(path.join(root,x)));
  check('Project manifest',pkgOk||other, pkgOk?'package.json valid':other?'non-Node project manifest found':'No valid project manifest','Create/fix a package.json or supported project manifest');
  const installedSkill=fs.existsSync(safePath(root,'.claude/skills/init-helpful-workflow/SKILL.md'));
  const harness=installedSkill && (commandAvailable('claude') || evidence.claude?.invokedFromClaude===true);
  check('Claude Code harness',harness, harness?'Claude workflow skill installed; agent/executable confirmed':'Claude invocation/executable not confirmed','Install Claude Code and run /init-helpful-workflow inside Claude; agent should provide verified harness evidence');
  const paths=(evidence.capabilityPaths || []).filter(x=>typeof x==='string' && path.isAbsolute(x) && fs.existsSync(x));
  const skills=discoverCapabilities(root,paths);
  // Dynamically discover installed OpenSpec / Superpowers; never assume a slash command name.
  const opsx=requiredCapabilities.openspec.every(set=>hasCapability(skills,set));
  const sp=requiredCapabilities.superpowers.every(set=>hasCapability(skills,set));
  check('OpenSpec',opsx,opsx?'Specification and archive/sync skills present':'Missing supported OpenSpec proposal/archive skills','Install or update OpenSpec skills for Claude Code (openspec init/update)');
  check('Superpowers',sp,sp?'TDD and implementation skills present':'Missing TDD or execution skills','Install Superpowers plugin and verify test-driven-development plus execution capability');
  const integration=readJson(safePath(root,'.claude/helpful-workflow/integrations.json'),{atlassianMcp:'unknown',confluenceRead:'unknown',agenticQE:'unknown'});
  check('Atlassian MCP',integration.atlassianMcp==='available',integration.atlassianMcp,'Optional: configure and test Atlassian MCP from Claude',false);
  check('Confluence read',integration.confluenceRead==='available',integration.confluenceRead,'Optional: verify an actual Confluence page read with Claude MCP',false);
  const qeSkills=skills.some(s=>/^(agentic-qe|aqe)/.test(s.name));
  check('Agentic QE',integration.agenticQE==='available'||qeSkills,integration.agenticQE==='available'?'Agent-reported available':qeSkills?'Agentic QE-related skill found':integration.agenticQE,'Optional: install/verify Agentic QE; skip remains an explicit human choice',false);
  return {ready:failures.length===0,checkedAt:now(),checks,failures,warnings,discoveredSkills:skills.map(({name,path:p})=>({name,path:p,checksum:hashFile(p)})),harness:'claude'};
}
export function verifyPreflight(root,evidence={}) {
  const report=assessPrerequisites(root,evidence);
  writeInRoot(root,'.claude/helpful-workflow/preflight.json',JSON.stringify(report,null,2)+'\n');
  return report;
}
export function integrationStatus(root) {return readJson(safePath(root,'.claude/helpful-workflow/integrations.json'),{atlassianMcp:'unknown',confluenceRead:'unknown',agenticQE:'unknown',updatedAt:null});}
export function recordIntegrations(root,input) {
  const existing=integrationStatus(root);
  const statuses=['unknown','available','unavailable','failed'];
  const value={...existing};
  for (const key of ['atlassianMcp','confluenceRead','agenticQE']) {
    if(input[key]!==undefined) {
      if(!statuses.includes(input[key])) throw new WorkflowError(`Invalid ${key} status`, 'BAD_INTEGRATION');
      value[key]=input[key];
    }
  }
  // Registration alone is never proof that a Confluence READ succeeded.
  if (value.confluenceRead==='available' && (!input.confluenceReadEvidence || typeof input.confluenceReadEvidence.pageUrl!=='string' || input.confluenceReadEvidence.succeeded!==true)) throw new WorkflowError('Confluence available status requires actual successful read evidence', 'READ_NOT_VERIFIED');
  if(value.confluenceRead==='available') {
    const u=new URL(input.confluenceReadEvidence.pageUrl);
    if(u.protocol!=='https:' || u.username || u.password || /(?:token|api[_-]?key|secret|password|auth)/i.test(u.search+u.hash))throw new WorkflowError('Confluence read evidence URL contains insecure scheme or secrets', 'BAD_URL');
  }
  if(value.atlassianMcp!=='available' && value.confluenceRead==='available') throw new WorkflowError('Cannot mark Confluence accessible with failing/unknown MCP','READ_NOT_VERIFIED');
  if(input.agenticQE==='available') {
    const e=input.agenticQeEvidence;
    if(!e || !['skill','tool'].includes(e.kind) || typeof e.name!=='string' || !e.name.trim() || e.verified!==true) throw new WorkflowError('Agentic QE availability requires agent-verified skill/tool capability evidence', 'QE_NOT_VERIFIED');
    value.agenticQeEvidence={kind:e.kind,name:e.name,verifiedAt:now()};
  }
  if(input.confluenceReadEvidence && value.confluenceRead==='available') value.confluenceReadEvidence={pageUrl:input.confluenceReadEvidence.pageUrl,verifiedAt:now()};
  value.updatedAt=now();
  writeInRoot(root,'.claude/helpful-workflow/integrations.json',JSON.stringify(value,null,2)+'\n');
  return value;
}
