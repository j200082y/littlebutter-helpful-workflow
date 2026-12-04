import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {hash,hashFile,now,readJson,writeInRoot,validateSlug,requireFile} from './io.js';
import {safePath,WorkflowError} from './paths.js';
import {initializationStatus} from './reconciliation.js';
import {integrationStatus} from './prerequisites.js';

const BEGIN='<!-- helpful-workflow:state-json:start -->';
const END='<!-- helpful-workflow:state-json:end -->';
const CHANGE_DIR = name => `openspec/changes/${validateSlug(name)}`;
const statePath = name => `${CHANGE_DIR(name)}/WORKFLOW_STATE.md`;
const yaml = s => JSON.stringify(s===undefined||s===null?'':String(s));
function assertPhase(state,allowed,action) {if(!allowed.includes(state.phase))throw new WorkflowError(`${action} prohibited in phase ${state.phase}; allowed: ${allowed.join(', ')}`, 'BAD_PHASE');}
function gate(condition,message) {if(!condition)throw new WorkflowError(message,'GATE_BLOCKED');}
function renderState(s) {
 const lines=['---',`workflow_version: ${yaml(s.workflow_version)}`,`phase: ${yaml(s.phase)}`];
 for(const section of ['specification','test_strategy','implementation','agentic_qe','verification','archive']){
   lines.push(`${section}:`);
   for(const [k,v] of Object.entries(s[section]||{})) if(v===null || ['string','number','boolean'].includes(typeof v)) lines.push(`  ${k}: ${yaml(v)}`);
 }
 lines.push('---','','# Helpful Workflow State','','This file is machine-managed. Use /continue-feature or the CLI to perform transitions.','','',BEGIN,'```json',JSON.stringify(s,null,2),'```',END,'');
 return lines.join('\n');
}
export function readState(root,name) {
 let p=safePath(root,statePath(name));
 if(!fs.existsSync(p)) {
   const archived=readJson(safePath(root,`.claude/helpful-workflow/state-cache/${name}.json`));
   if(archived?.phase==='archived' && archived.archive?.path && fs.existsSync(safePath(root,`${archived.archive.path}/WORKFLOW_STATE.md`))) return archived;
   throw new WorkflowError(`Missing active change state: ${name}`, 'MISSING_STATE');
 }
 const body=fs.readFileSync(p,'utf8');
 const start=body.indexOf(BEGIN),end=body.indexOf(END);
 if(start<0||end<=start)throw new WorkflowError('State JSON markers are missing', 'BAD_STATE');
 const fragment=body.slice(start+BEGIN.length,end).trim();
 if(!fragment.startsWith('```json\n')||!fragment.endsWith('\n```'))throw new WorkflowError('State JSON block malformed','BAD_STATE');
 const s=JSON.parse(fragment.slice(8,-4));
 if(s.change!==name || !s.phase || s.workflow_version!=='1.0.0' || !s.specification || !s.agentic_qe)throw new WorkflowError('State schema invalid','BAD_STATE');
 return s;
}
export function writeState(root,name,s,event,details={}) {
 s.updatedAt=now(); s.sequence=(s.sequence || 0)+1;
 writeInRoot(root,statePath(name),renderState(s));
 writeInRoot(root,`.claude/helpful-workflow/state-cache/${name}.json`,JSON.stringify(s,null,2)+'\n');
 const logRel=`.claude/helpful-workflow/audit/${name}.jsonl`,file=safePath(root,logRel);
 fs.mkdirSync(path.dirname(file),{recursive:true});
 fs.appendFileSync(file,JSON.stringify({at:s.updatedAt,sequence:s.sequence,event,phase:s.phase,details})+'\n');
 return s;
}
export function newState(name,description){return {
 workflow_version:'1.0.0',change:name,description,phase:'draft_spec',createdAt:now(),sequence:0,
 specification:{status:'draft',revision:null,approved_by:null,approved_at:null},
 test_strategy:{status:'pending',revision:null,approved_by:null,approved_at:null},
 implementation:{status:'pending',harness:'claude',executor:'superpowers',checkpoint:null,reconciliation_status:'none'},
 agentic_qe:{status:'awaiting-decision',decision:null,question:null,reason:null,review_round:0,code_revision:null},
 verification:{status:'pending',evidence_revision:null,at:null},
 archive:{status:'pending'},confluence:{status:'pending',links:[]},tddEvidence:[],history:[]
};}
function checkedUrl(u) {
 let url;
 try{url=new URL(u);}catch{throw new WorkflowError('Invalid Confluence URL','BAD_URL');}
 if(url.protocol!=='https:' || !url.hostname || url.username || url.password || /(?:token|api[_-]?key|secret|password|auth|access[_-]?key)/i.test(url.search+url.hash))throw new WorkflowError('Unsafe Confluence URL (HTTPS, no credentials or secret query strings)','BAD_URL');
 return url.toString();
}
export function validateLinks(links){if(!Array.isArray(links)||!links.every(x=>typeof x==='string')||links.length>30)throw new WorkflowError('Confluence links must be an array (max 30)','BAD_URL');return [...new Set(links.map(checkedUrl))];}
export function canReadConfluence(integrations) {return integrations.atlassianMcp==='available' && integrations.confluenceRead==='available';}
export async function resolveConfluenceReferences(integrations,links,readPage) {
 const refs=[]; let knownFailure=!canReadConfluence(integrations);
 for(const link of validateLinks(links)) {
   if(knownFailure){refs.push({url:link,status:'unread',reason:'Atlassian MCP or Confluence read is known unavailable; no read attempted'});continue;}
   try{
     const content=await readPage(link);
     if(!content||typeof content!=='object'||typeof content.summary!=='string'||!content.summary.trim())throw new Error('Empty/invalid Confluence read');
     refs.push({url:link,status:'read',summary:content.summary,requirements:Array.isArray(content.requirements)?content.requirements:[]});
   }catch(err){knownFailure=true;refs.push({url:link,status:'unread',reason:`Confluence read failed: ${String(err.message).slice(0,140)}`});}
 }
 return {refs,failed:knownFailure,attempted:refs.filter(r=>r.status==='read').length + (knownFailure && canReadConfluence(integrations)?1:0)};
}
export function createChange(root,name,{description,confluenceAnswer,links=[]}){
 validateSlug(name);
 gate(initializationStatus(root).ready, 'Initialize and approve guidelines before kickoff');
 gate(typeof description==='string' && description.trim().length>3,'Feature description required');
 gate(['yes','no'].includes(confluenceAnswer),'Explicit Confluence yes/no answer required');
 const urls=confluenceAnswer==='yes'?validateLinks(links):[];
 gate(confluenceAnswer==='no'||urls.length>0,'Yes requires Confluence URL(s)');
 const dir=safePath(root,CHANGE_DIR(name));
 if(fs.existsSync(dir))throw new WorkflowError('Change already exists; resume instead of replacing it', 'EXISTS');
 const state=newState(name,description);
 const integration=integrationStatus(root);
 const readable=canReadConfluence(integration);
 const refs=urls.map(url=>({url,status:readable?'pending-read':'unread',reason:readable?'Awaiting real MCP read':'MCP/Confluence unavailable; do not attempt read'}));
 state.confluence={status:confluenceAnswer==='no'?'none':readable?'pending-read':'unread',links:refs};
 writeInRoot(root,`${CHANGE_DIR(name)}/CONFLUENCE_REFERENCES.md`,renderReferences(state.confluence));
 writeState(root,name,state,'change-created',{referenceCount:urls.length,confluenceStatus:state.confluence.status});
 return state;
}
function renderReferences(item){return ['# Confluence references','',''+(item.status==='none'?'No Confluence references supplied.':'Confluence pages:') ,'', ...item.links.map(r=>`- ${r.url} — **${r.status}**${r.reason?`: ${r.reason}`:''}${r.summary?`\n  - Verified summary: ${r.summary.replace(/\s+/g,' ').slice(0,800)}`:''}`),''].join('\n');}
export function recordReferences(root,name,entries){
 const s=readState(root,name);assertPhase(s,['draft_spec'],'Record references');
 const expected=s.confluence.links.map(x=>x.url);
 if(!Array.isArray(entries)||entries.length!==expected.length)throw new WorkflowError('All expected references must be reported','BAD_REFERENCES');
 const ready=canReadConfluence(integrationStatus(root));
 for(let i=0;i<entries.length;i++){
   const r=entries[i];
   gate(Object.keys(r).every(k=>['url','status','summary','requirements','reason'].includes(k)), 'Reference records must not carry credentials, tokens or undocumented fields');
   if(r.summary!==undefined)gate(typeof r.summary==='string' && r.summary.length<=4000 && !/(?:bearer\s+[A-Za-z0-9_.-]{8,}|(?:api[_-]?key|access[_-]?token|password)\s*[:=]\s*\S+)/i.test(r.summary),'Unsafe summary contains secret-like text');
   if(r.requirements!==undefined)gate(Array.isArray(r.requirements) && r.requirements.length<=100 && r.requirements.every(x=>typeof x==='string' && x.length<=1000 && !/(?:bearer\s+[A-Za-z0-9_.-]{8,}|(?:api[_-]?key|access[_-]?token|password)\s*[:=]\s*\S+)/i.test(x)),'Unsafe/invalid referenced requirements');
   gate(r.url===expected[i] && ['read','unread'].includes(r.status),'Reference URL/status mismatch');
   if(r.status==='read')gate(ready && typeof r.summary==='string' && r.summary.trim(),'Cannot claim pages were read while integration unavailable or without actual summary');
 }
 s.confluence={status:entries.every(e=>e.status==='read')?'read':entries.some(e=>e.status==='read')?'partial':'unread',links:entries};
 writeInRoot(root,`${CHANGE_DIR(name)}/CONFLUENCE_REFERENCES.md`,renderReferences(s.confluence));
 return writeState(root,name,s,'references-recorded',{status:s.confluence.status});
}
function fileTree(root,rel){
 const dest=safePath(root,rel);
 if(!fs.existsSync(dest))return [];
 if(fs.statSync(dest).isFile())return [rel];
 const list=[];
 for(const entry of fs.readdirSync(dest,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
   if(entry.isSymbolicLink())throw new WorkflowError('Symlinks not allowed in OpenSpec artifact tree','SYMLINK_ESCAPE');
   const child=`${rel}/${entry.name}`;
   if(entry.isDirectory())list.push(...fileTree(root,child)); else if(entry.isFile())list.push(child);
 }
 return list;
}
function revisionInDir(root,base,stage){
 const files = stage==='spec'?[`${base}/proposal.md`,`${base}/design.md`,`${base}/tasks.md`,...fileTree(root,`${base}/specs`)]:[`${base}/TEST_STRATEGY.md`];
 if(stage==='spec')gate(files.length>3,'OpenSpec proposal, design, tasks and delta specs required');
 const normalized=files.map(rel=> {
    const abs=requireFile(root,rel);
    // Task completion marks are mutable implementation progress, not a business-spec edit.
    const checksum=rel.endsWith('/tasks.md')?hash(fs.readFileSync(abs,'utf8').replace(/- \[\s*[xX ]\s*\]/g,'- [ ]')):hashFile(abs);
    return `${rel.slice(base.length+1)}:${checksum}`;
  });
 return hash(normalized.sort().join('\n'));
}
function revision(root,name,stage){return revisionInDir(root,CHANGE_DIR(name),stage);}
export function submitSpec(root,name){
 const s=readState(root,name);assertPhase(s,['draft_spec','spec_review'],'Submit specification');
 gate(s.confluence.status!=='pending-read','Complete recorded Confluence page reads (or mark unread with warning) before submitting specification');
 const rev=revision(root,name,'spec');
 s.specification={status:'review',revision:rev,approved_by:null,approved_at:null};
 s.phase='spec_review';s.test_strategy.status='pending';
 return writeState(root,name,s,'specification-submitted',{revision:rev});
}
export function submitTests(root,name){
 const s=readState(root,name);assertPhase(s,['test_strategy_draft','test_strategy_review'],'Submit test strategy');
 gate(s.specification.status==='approved'&&revision(root,name,'spec')===s.specification.revision,'Approved specification changed');
 const body=fs.readFileSync(requireFile(root,`${CHANGE_DIR(name)}/TEST_STRATEGY.md`),'utf8');
 const matches=[...body.matchAll(/^\s*(?:#{1,6}\s+|[-*]\s+|\|\s*)?(TEST-\d{3,})\b/gm)];
 const ids=matches.map(x=>x[1]);
 gate(ids.length>0 && new Set(ids).size===ids.length,'Test strategy needs distinct TEST-### definitions per test case');
 for(let i=0;i<matches.length;i++){
   const section=body.slice(matches[i].index,i+1<matches.length?matches[i+1].index:undefined);
   gate(/\bREQ-\d{3,}\b/.test(section),`Test ${matches[i][1]} requires its own linked REQ-### requirement`);
 }
 const rev=revision(root,name,'tests');
 s.test_strategy={status:'review',revision:rev,approved_by:null,approved_at:null};s.phase='test_strategy_review';
 return writeState(root,name,s,'test-strategy-submitted',{revision:rev,testCases:ids.length});
}
export function approveStage(root,name,stage,{actor='developer'}={}){
 const s=readState(root,name);
 if(stage==='spec') {
   assertPhase(s,['spec_review'],'Spec approval');gate(s.specification.status==='review'&&revision(root,name,'spec')===s.specification.revision,'Specification revision changed since review');
   s.specification={status:'approved',revision:s.specification.revision,approved_by:actor,approved_at:now()};s.phase='test_strategy_draft';
 } else if(stage==='tests'){
   assertPhase(s,['test_strategy_review'],'Test approval');gate(s.test_strategy.status==='review'&&revision(root,name,'tests')===s.test_strategy.revision && revision(root,name,'spec')===s.specification.revision,'Approved artifacts changed since review');
   s.test_strategy={status:'approved',revision:s.test_strategy.revision,approved_by:actor,approved_at:now()};s.phase='implementation';s.implementation.status='in-progress';
   saveCheckpoint(root,name,s);
 }else throw new WorkflowError('Stage must be spec or tests','BAD_STAGE');
 return writeState(root,name,s,`approved-${stage}`,{actor});
}
export function snapshot(root) {
 // Git tracks changed, new and deleted paths. Also works on non-Git repos.
 const git=spawnSync('git',['-C',root,'ls-files','-co','--exclude-standard','-z'],{encoding:'buffer',timeout:4000});
 let rels=[];
 if(git.status===0) rels=git.stdout.toString('utf8').split('\0').filter(Boolean);
 else {
   const recurse=(dir,depth)=>{
     if(depth>20)throw new WorkflowError('Repository exceeds maximum traversal depth','SNAPSHOT_LIMIT');
     for(const ent of fs.readdirSync(safePath(root,dir),{withFileTypes:true})){
       const next=`${dir}/${ent.name}`;
       if(ent.isDirectory() && !ent.isSymbolicLink() && !['node_modules','.git','dist','.next','.venv','coverage'].includes(ent.name))recurse(next,depth+1);
       else if(ent.isFile())rels.push(next);
     }
   };
   for(const ent of fs.readdirSync(root,{withFileTypes:true})) {
     if(ent.isDirectory() && !ent.isSymbolicLink() && !['node_modules','.git','dist','.next','.venv','coverage'].includes(ent.name))recurse(ent.name,0);
     else if(ent.isFile())rels.push(ent.name);
   }
 }
 const files={};
 for(const rel of new Set(rels).values()){
   const normalized=rel.replaceAll('\\','/');
   if(normalized.startsWith('.claude/helpful-workflow/') || normalized.endsWith('/WORKFLOW_STATE.md') || normalized.startsWith('node_modules/') || normalized.startsWith('.git/') || normalized.includes('\0')) continue;
   // Ignore malicious paths returned by malformed git entries.
   let abs;try{abs=safePath(root,normalized);}catch{continue;}
   if(fs.existsSync(abs) && fs.statSync(abs).isFile()){
     const st=fs.statSync(abs); if(st.size > 20*1024*1024)continue;
     files[normalized]=hashFile(abs);
     if(Object.keys(files).length>5000)throw new WorkflowError('Too many repository files for safe checkpoint','SNAPSHOT_LIMIT');
   }
 }
 const sorted=Object.fromEntries(Object.entries(files).sort(([a],[b])=>a.localeCompare(b)));
 const head=spawnSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8',timeout:2000});
 return {files:sorted,codeRevision:hash(JSON.stringify(sorted)),gitHead:head.status===0?head.stdout.trim():null,at:now()};
}
function checkpointRel(name){return `.claude/helpful-workflow/checkpoints/${name}.json`;}
function saveCheckpoint(root,name,s) {
 const snap=snapshot(root);
 writeInRoot(root,checkpointRel(name),JSON.stringify(snap,null,2)+'\n');
 s.implementation.checkpoint=snap.codeRevision;
 s.implementation.reconciliation_status='clean';
 return snap;
}
function diffSnapshots(a,b) {
 const old=a?.files||{},current=b.files||{};
 return {added:Object.keys(current).filter(x=>!(x in old)),deleted:Object.keys(old).filter(x=>!(x in current)),changed:Object.keys(current).filter(x=>x in old && old[x]!==current[x])};
}
export function resumeInspection(root,name){
 const s=readState(root,name);
 assertPhase(s,['implementation','resume_review','qe_decision','qe_running','verification','reconciliation'],'Resume');
 const saved=readJson(safePath(root,checkpointRel(name)));
 if(!saved || !saved.codeRevision || hash(JSON.stringify(saved.files))!==saved.codeRevision)throw new WorkflowError('Checkpoint missing, corrupt, or not trustworthy; manual reconciliation required','UNRELIABLE_CHECKPOINT');
 const current=snapshot(root),diff=diffSnapshots(saved,current),count=Object.values(diff).reduce((n,arr)=>n+arr.length,0);
 if(!count && s.phase==='resume_review') {s.phase='implementation';s.implementation.reconciliation_status='clean';writeState(root,name,s,'resume-no-change');}
 if(count && s.phase!=='resume_review') {
   s.implementation.reconciliation_status='pending-review';s.previousPhase=s.phase;s.phase='resume_review';
   invalidateEvidence(s);
   writeInRoot(root,`.claude/helpful-workflow/pending/${name}-resume-diff.json`,JSON.stringify({baseline:saved,current,diff},null,2)+'\n');
   writeState(root,name,s,'resume-changes-detected',{diff});
 }
 return {phase:s.phase,changeCount:count,diff,report:count?`.claude/helpful-workflow/pending/${name}-resume-diff.json`:null,currentRevision:current.codeRevision};
}
function invalidateEvidence(s){s.agentic_qe={...s.agentic_qe,status:'awaiting-decision',decision:null,code_revision:null};s.verification={status:'invalidated',evidence_revision:null,at:null};}
export function reconcileResume(root,name,assessment){
 const s=readState(root,name);assertPhase(s,['resume_review'],'Resume reconciliation');
 const pending=readJson(requireFile(root,`.claude/helpful-workflow/pending/${name}-resume-diff.json`));
 const current=snapshot(root),latestDiff=diffSnapshots(pending.baseline,current);
 const paths=[...latestDiff.added,...latestDiff.deleted,...latestDiff.changed].sort();
 gate(paths.length>0,'No changes to reconcile');
 gate(Array.isArray(assessment.files)&&assessment.files.length===paths.length,'Every changed/new/deleted path requires explicit review');
 const actual=assessment.files.map(x=>x.path).sort();
 gate(actual.every((x,i)=>x===paths[i]),'Assessment paths do not match current diff');
 for(const f of assessment.files){gate(['compatible','conflicting','unknown'].includes(f.classification)&&typeof f.reason==='string'&&f.reason.trim(),'Each path needs supported assessment');}
 gate(assessment.tasksReviewed===true && assessment.testsReviewed===true && assessment.specReviewed===true && assessment.designReviewed===true,'Review tasks, affected tests, approved spec and approved design');
 gate(Array.isArray(assessment.retest),'List tests that require fresh execution');
 if(assessment.files.some(f=>f.classification!=='compatible')){
   s.phase='spec_review';s.specification.status='review';s.specification.approved_by=null;s.specification.approved_at=null;
   s.test_strategy.status='pending';s.test_strategy.approved_by=null;s.test_strategy.approved_at=null;
   s.implementation.reconciliation_status='conflicting-review-required';
   invalidateEvidence(s);
   // Preserve all code; the agent/human must revise spec and obtain new approvals.
   return writeState(root,name,s,'resume-conflict',{assessment});
 }
 s.phase='implementation';s.implementation.status='in-progress';s.implementation.reconciliation_status='compatible-reviewed';
 invalidateEvidence(s);saveCheckpoint(root,name,s);
 return writeState(root,name,s,'resume-compatible',{assessment});
}
export function recordTdd(root,name,evidence){
 const s=readState(root,name);assertPhase(s,['implementation'],'Record TDD');
 gate(typeof evidence.testId==='string' && /^TEST-\d{3,}$/.test(evidence.testId),'TDD evidence must identify an approved test ID');
 gate(['fail','pass','refactor-pass'].includes(evidence.result) && typeof evidence.command==='string' && !!evidence.command.trim(),'TDD evidence must record command and result');
 s.tddEvidence.push({...evidence,at:now()});
 return writeState(root,name,s,'tdd-evidence',{testId:evidence.testId,result:evidence.result});
}
export function implementationDone(root,name){
 const s=readState(root,name);assertPhase(s,['implementation'],'Finish implementation');
 gate(s.specification.status==='approved' && s.test_strategy.status==='approved','Approved specification and test strategy mandatory');
 gate(revision(root,name,'spec')===s.specification.revision && revision(root,name,'tests')===s.test_strategy.revision,'Approved artifacts modified since review');
 const tasks=fs.readFileSync(requireFile(root,`${CHANGE_DIR(name)}/tasks.md`),'utf8');
 gate(/- \[[xX]\]/.test(tasks) && !/- \[ \]/.test(tasks),'All tasks.md checklist items must be complete');
 gate(s.tddEvidence.some(x=>x.result==='fail') && s.tddEvidence.some(x=>x.result==='pass'||x.result==='refactor-pass'),'Recorded RED and GREEN TDD evidence required');
 const prior=readJson(requireFile(root,checkpointRel(name)));
 const current=snapshot(root);gate(prior.codeRevision===current.codeRevision,'Unreconciled files changed; run resume inspection/reconciliation and checkpoint before completion');
 s.phase='qe_decision';s.implementation.status='completed';invalidateEvidence(s);
 return writeState(root,name,s,'implementation-completed');
}
export function commitCheckpoint(root,name){
 const s=readState(root,name);assertPhase(s,['implementation'],'Checkpoint');
 saveCheckpoint(root,name,s);
 return writeState(root,name,s,'implementation-checkpoint');
}
export function qeDecision(root,name,action,{question,reason}={}){
 const s=readState(root,name);assertPhase(s,['qe_decision'],'QE decision');
 gate(s.agentic_qe.status==='awaiting-decision','Developer must select QE run or skip; prior decision pending');
 const snap=snapshot(root),checkpoint=readJson(requireFile(root,checkpointRel(name)));
 gate(snap.codeRevision===checkpoint.codeRevision,'Code changed since checkpoint; reconcile before QE decision');
 if(action==='run'){
   gate(typeof question==='string' && question.trim().length>=5 && question.length<=800,'Run requires a bounded developer-supplied question');
   gate(integrationStatus(root).agenticQE==='available','Agentic QE unavailable; user must explicitly choose skip or install/verify QE');
   s.agentic_qe={status:'running',decision:'run',question,reason:null,review_round:s.agentic_qe.review_round+1,code_revision:snap.codeRevision};s.phase='qe_running';
 }else if(action==='skip'){
   s.agentic_qe={status:'skipped',decision:'skip',question:null,reason:reason||null,review_round:s.agentic_qe.review_round+1,code_revision:snap.codeRevision};s.phase='verification';
 }else throw new WorkflowError('QE choice must be explicit run or skip','BAD_QE');
 return writeState(root,name,s,`qe-${action}`,{question:action==='run'?question:null,reason:action==='skip'?reason:null});
}
export function qeComplete(root,name,findings){
 const s=readState(root,name);assertPhase(s,['qe_running'],'QE completion');
 gate(s.agentic_qe.decision==='run' && s.agentic_qe.status==='running','QE run not in progress');
 gate(findings && typeof findings.summary==='string' && typeof findings.blocking==='boolean' && typeof findings.requiresRefinement==='boolean' && typeof findings.materialSpecChange==='boolean','Structured QE findings required');
 const current=snapshot(root);gate(current.codeRevision===s.agentic_qe.code_revision,'Code changed during QE; resume reconciliation is required');
 writeInRoot(root,`.claude/helpful-workflow/qe/${name}-round-${s.agentic_qe.review_round}.json`,JSON.stringify(findings,null,2)+'\n');
 if(findings.materialSpecChange){
   s.phase='spec_review';s.specification.status='review';s.specification.approved_at=null;s.specification.approved_by=null;
   s.test_strategy.status='pending';invalidateEvidence(s);
 } else if(findings.blocking||findings.requiresRefinement){
   s.phase='implementation';s.implementation.status='in-progress';invalidateEvidence(s);
 } else {
   s.agentic_qe.status='completed';s.phase='verification';
 }
 return writeState(root,name,s,'qe-findings',{findings});
}
export function verifyFinal(root,name,evidence){
 const s=readState(root,name);assertPhase(s,['verification'],'Final verification');
 gate((s.agentic_qe.decision==='run' && s.agentic_qe.status==='completed') || (s.agentic_qe.decision==='skip'&&s.agentic_qe.status==='skipped'),'QE gate requires valid run/completed or skip/skipped');
 const rev=snapshot(root).codeRevision;
 gate(rev===s.agentic_qe.code_revision,'Material code changes invalidate QE decision; reconcile and choose again');
 gate(evidence && evidence.codeRevision===rev && evidence.specRevision===s.specification.revision && evidence.testRevision===s.test_strategy.revision,'Verification evidence must match final code and approved artifact revisions');
 for(const key of ['approvedTests','regressions','build','staticAnalysis','requiredChecks','traceability','tasks','specConsistency','qeFindings']){
   const result=evidence[key];
   gate(result && result.passed===true && typeof result.details==='string' && !!result.details.trim(),`Missing or failed verification: ${key}`);
 }
 gate(evidence.blockingIssues===0,'Unresolved blocking issues prevent verification');
 const file=`.claude/helpful-workflow/verification/${name}.json`;
 writeInRoot(root,file,JSON.stringify({...evidence,verifiedAt:now()},null,2)+'\n');
 s.verification={status:'passed',evidence_revision:rev,source_revision:sourceCodeRevision(root),at:now()};s.phase='reconciliation';
 return writeState(root,name,s,'verified',{evidencePath:file});
}
export function sourceCodeRevision(root) {
 const files=snapshot(root).files;
 const normalized=Object.fromEntries(Object.entries(files).filter(([rel])=>!rel.startsWith('openspec/')).sort(([a],[b])=>a.localeCompare(b)));
 return hash(JSON.stringify(normalized));
}
export function archiveState(root,name,evidence){
 const activeExists=fs.existsSync(safePath(root,statePath(name)));
 const s=activeExists?readState(root,name):readJson(requireFile(root,`.claude/helpful-workflow/state-cache/${name}.json`));
 gate(s?.change===name,'Missing trusted state cache');
 assertPhase(s,['reconciliation'],'Archive');
 gate(s.verification.status==='passed' && sourceCodeRevision(root)===s.verification.source_revision,'Production code changed since final verification');
 gate(evidence?.openspecSynced===true && evidence?.openspecArchived===true,'OpenSpec sync/archive evidence required');
 const archivePath=`openspec/changes/archive/${evidence.archiveName||name}`;
 const archiveDir=safePath(root,archivePath);
 gate(fs.existsSync(archiveDir) && fs.statSync(archiveDir).isDirectory(),'OpenSpec archive directory not found');
 gate(fileTree(root,'openspec/specs').some(x=>x.endsWith('.md')),'Accepted OpenSpec specifications not found');
 for(const rel of ['proposal.md','design.md','tasks.md','TEST_STRATEGY.md','WORKFLOW_STATE.md','CONFLUENCE_REFERENCES.md']) gate(fs.existsSync(safePath(root,`${archivePath}/${rel}`)),`Archive missing preserved ${rel}`);
 gate(fileTree(root,`${archivePath}/specs`).length>0,'Archived approved delta specifications are missing');
 gate(revisionInDir(root,archivePath,'spec')===s.specification.revision,'Archived specifications/tasks do not match the human-approved revision');
 gate(revisionInDir(root,archivePath,'tests')===s.test_strategy.revision,'Archived test strategy does not match the human-approved revision');
 s.archive={status:'archived',path:archivePath,at:now(),evidence};s.phase='archived';
 // When OpenSpec moved the change, persist state there, and avoid rewriting the active path.
 writeInRoot(root,`${archivePath}/WORKFLOW_STATE.md`,renderState(s));
 const active=safePath(root,statePath(name));
 if(fs.existsSync(active)) {
   // OpenSpec may have copied instead of moved: keep both governed state files.
   writeState(root,name,{...s,phase:'archived'},'archived',{path:archivePath});
 } else {
   writeInRoot(root,`.claude/helpful-workflow/state-cache/${name}.json`,JSON.stringify(s,null,2)+'\n');
   const logfile=safePath(root,`.claude/helpful-workflow/audit/${name}.jsonl`);
   fs.appendFileSync(logfile,JSON.stringify({at:now(),event:'archived',phase:'archived',details:{path:archivePath}})+'\n');
 }
 return s;
}
