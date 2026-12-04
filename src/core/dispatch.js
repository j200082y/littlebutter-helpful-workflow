import { WorkflowError } from './paths.js';
// Parses the exact text after the Claude slash command; it does not execute commands.
export function tokenize(input){
 if(typeof input!=='string')throw new WorkflowError('Command arguments must be text','BAD_ARGUMENTS');
 const tokens=[];let part='',quoted=null,escaped=false,started=false;
 for(const c of input){
   if(escaped){part+=c;escaped=false;started=true;continue;}
   if(c==='\\' && quoted==='"'){escaped=true;continue;}
   if((c==='"'||c==="'") && !quoted){quoted=c;started=true;continue;}
   if(c===quoted){quoted=null;continue;}
   if(/\s/.test(c) && !quoted){if(started){tokens.push(part);part='';started=false;}continue;}
   part+=c;started=true;
 }
 if(quoted||escaped)throw new WorkflowError('Unterminated quote/escape in command arguments','BAD_ARGUMENTS');
 if(started)tokens.push(part);
 return tokens;
}
export function parseSlashCommand(family,input) {
 const t=tokenize(input);
 if(family==='init-helpful-workflow'){
   if(t.length===0)return {family,action:'prepare'};
   if(t.length===1 && ['status','approve'].includes(t[0]))return {family,action:t[0]};
 }else if(family==='kickoff-new-feature'){
   if(t.length>0)return {family,action:'kickoff',description:t.join(' ')};
 }else if(family==='continue-feature'){
   if(t.length>=1 && /^[a-z][a-z0-9-]*$/.test(t[0])){
     const [change,sub,...rest]=t;
     if(!sub && !rest.length)return {family,action:'resume',change};
     if(['status','approve','verify','archive'].includes(sub) && rest.length===0)return {family,action:sub,change};
     if(sub==='revise' && rest.length>0)return {family,action:sub,change,feedback:rest.join(' ')};
   }
 }else if(family==='specialist-qe'){
   if(t.length>=2){const [change,sub,...rest]=t;
     if(!/^[a-z][a-z0-9-]*$/.test(change))throw new WorkflowError('Invalid change name','BAD_ARGUMENTS');
     if(sub==='status'&&rest.length===0)return {family,change,action:'status'};
     if(sub==='run'&&rest.length>0)return {family,change,action:'run',question:rest.join(' ')};
     if(sub==='skip')return {family,change,action:'skip',reason:rest.length?rest.join(' '):null};
   }
 }
 throw new WorkflowError(`Unsupported ${family} arguments. Use documented syntax; do not infer intent.`, 'BAD_ARGUMENTS');
}
