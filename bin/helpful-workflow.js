#!/usr/bin/env node
import fs from 'node:fs';
import {getAdapter} from '../src/core/adapters.js';
import {resolveRepoRoot,WorkflowError} from '../src/core/paths.js';
import {status as installStatus} from '../src/core/installer.js';
import {assessPrerequisites, verifyPreflight,recordIntegrations,integrationStatus} from '../src/core/prerequisites.js';
import {prepareInitialization,proposeGuidelines,approveGuidelines,initializationStatus} from '../src/core/reconciliation.js';
import {parseSlashCommand} from '../src/core/dispatch.js';
import * as state from '../src/core/state-machine.js';
const raw = process.argv.slice(2);
const json = obj => process.stdout.write(JSON.stringify(obj,null,2)+'\n');
const fail = (text,code='INVALID_COMMAND')=>{throw new WorkflowError(text,code);};
const flag=(args,k,defaultValue=null)=>{const ix=args.indexOf(k);return ix<0?defaultValue:args[ix+1]??fail(`Missing value after ${k}`);};
const input=(args,k)=>{const f=flag(args,k);if(!f)return fail(`Required ${k} <JSON-file>`);return JSON.parse(fs.readFileSync(f,'utf8'));};
const usage=()=>process.stdout.write(`helpful-workflow v1.0.0\n\nCommands:\n  install [--harness claude] [--root PATH] [--force]\n  status | doctor | repair | uninstall --harness claude\n  init preflight [--evidence JSON] | prepare [--evidence JSON] | propose --testing PATH --coding PATH --report JSON | approve | status\n  integration status | record --file JSON\n  parse <skill-name> --file TEXT_FILE\n  change create NAME --description TEXT --confluence yes|no [--links JSON]\n  change status NAME | submit-spec NAME | submit-tests NAME | approve NAME spec|tests\n  change checkpoint NAME | resume NAME | reconcile NAME --file JSON | tdd NAME --file JSON | done NAME\n  change references NAME --file JSON | verify NAME --file JSON | archive NAME --file JSON\n  qe status NAME | run NAME --question TEXT | skip NAME [--reason TEXT] | complete NAME --file JSON\nUse --root to select a consuming repository. No framework is invoked by install/postinstall.\n`);
try {
 if(!raw.length||['help','--help','-h'].includes(raw[0])){usage();process.exit(0);}
 const rootOpt=flag(raw,'--root');const args=raw.filter((x,i)=>x!=='--root' && (i===0||raw[i-1]!=='--root'));
 const [cmd,sub,...rest]=args;
 if(['install','status','doctor','repair','uninstall'].includes(cmd)){
   const harness=flag(args,'--harness','claude');const adapter=getAdapter(harness);
   const ctx={explicitRoot:rootOpt,cwd:process.cwd(),env:process.env,force:args.includes('--force')};
   if(cmd==='install') json(adapter.install(ctx));
   if(cmd==='repair') json(adapter.repair(ctx));
   if(cmd==='uninstall') json(adapter.uninstall(ctx));
   if(cmd==='status') json(adapter.verify(ctx));
   if(cmd==='doctor') {const r=resolveRepoRoot(ctx);json({install:installStatus(ctx),initialization:initializationStatus(r),prerequisites:assessPrerequisites(r)});}
 }else if(cmd==='parse') {
   const textPath=flag(args,'--file');const txt=textPath?fs.readFileSync(textPath,'utf8'):flag(args,'--text');
   if(txt===null)fail('Expected --file with exact raw Claude arguments');
   json(parseSlashCommand(sub,txt));
 }else{
   const root=resolveRepoRoot({explicitRoot:rootOpt});
   if(cmd==='init'){
     if(sub==='preflight'){const r=verifyPreflight(root,flag(rest,'--evidence')?input(rest,'--evidence'):{});json(r);if(!r.ready)process.exitCode=2;}
     else if(sub==='prepare'){const r=prepareInitialization(root,flag(rest,'--evidence')?input(rest,'--evidence'):{});json(r);if(!r.ready)process.exitCode=2;}
     else if(sub==='propose') json(proposeGuidelines(root,{testingDraft:flag(rest,'--testing')||fail('--testing required'),codingDraft:flag(rest,'--coding')||fail('--coding required'),report:input(rest,'--report')}));
     else if(sub==='approve')json(approveGuidelines(root));
     else if(sub==='status')json(initializationStatus(root));
     else fail('Unknown init command');
   }else if(cmd==='integration'){
     if(sub==='status')json(integrationStatus(root));
     else if(sub==='record')json(recordIntegrations(root,input(rest,'--file')));
     else fail('Unknown integration command');
   }else if(cmd==='change'){
     const [name,part]=rest;
     if(sub==='create')json(state.createChange(root,name,{description:flag(rest,'--description'),confluenceAnswer:flag(rest,'--confluence'),links:flag(rest,'--links')?input(rest,'--links'):[]}));
     else if(sub==='status')json(state.readState(root,name));
     else if(sub==='submit-spec')json(state.submitSpec(root,name));
     else if(sub==='submit-tests')json(state.submitTests(root,name));
     else if(sub==='approve')json(state.approveStage(root,name,part));
     else if(sub==='checkpoint')json(state.commitCheckpoint(root,name));
     else if(sub==='resume')json(state.resumeInspection(root,name));
     else if(sub==='reconcile')json(state.reconcileResume(root,name,input(rest,'--file')));
     else if(sub==='tdd')json(state.recordTdd(root,name,input(rest,'--file')));
     else if(sub==='done')json(state.implementationDone(root,name));
     else if(sub==='references')json(state.recordReferences(root,name,input(rest,'--file')));
     else if(sub==='verify')json(state.verifyFinal(root,name,input(rest,'--file')));
     else if(sub==='archive')json(state.archiveState(root,name,input(rest,'--file')));
     else fail('Unknown change command');
   }else if(cmd==='qe'){
     if(sub==='status')json(state.readState(root,rest[0]).agentic_qe);
     else if(sub==='run')json(state.qeDecision(root,rest[0],'run',{question:flag(rest,'--question')}));
     else if(sub==='skip')json(state.qeDecision(root,rest[0],'skip',{reason:flag(rest,'--reason')}));
     else if(sub==='complete')json(state.qeComplete(root,rest[0],input(rest,'--file')));
     else fail('Unknown qe command');
   }else fail(`Unknown command: ${cmd}`);
 }
}catch(err){console.error(`${err.code||'ERROR'}: ${err.message}`);process.exitCode=1;}
