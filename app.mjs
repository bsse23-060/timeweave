import {DAYS,TIMES,slotName,scenarios,audit,explain,parseProblem,validate,scheduleCSV,editClosures,compareTimetables} from './src/solver.mjs';
const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const options=(select,pairs,selected)=>{select.replaceChildren(...pairs.map(([v,t])=>{const o=el('option',t);o.value=v;return o}));if(selected!==undefined)select.value=selected};
const slotPairs=Array.from({length:20},(_,s)=>[String(s),slotName(s)]);
let draft,problem,results,mode='exact',selected,base,custom,solvedBudget,stale=true,activeWorker=null,importEpoch=0,readingImport=false;
const colors=[['#267a6b','#dff4e9'],['#976018','#fff0d4'],['#5c4bb2','#e9e3ff'],['#a34165','#fce3ed'],['#346eaa','#e1f0ff']];
function cancelImport(){importEpoch++;if(readingImport){readingImport=false;$('import-status').textContent='Import cancelled because constraints changed.';}}
function load(){
 baseline=null;
 cancelImport();
 base=$('scenario').value==='custom'?custom:scenarios[$('scenario').value];draft=structuredClone(base);draft.blocked??=[];
 $('scenario-note').textContent=base.note;closureEditor();
 options($('course'),draft.courses.map(c=>[c.id,c.title]));selected=draft.courses[0].id;
 $('rooms').replaceChildren(...draft.rooms.map(r=>{const l=el('label',r.label,'room-line'),n=el('input');n.type='number';n.min=1;n.max=999;n.value=r.capacity;n.setAttribute('aria-label',r.label+' capacity');n.addEventListener('input',()=>{r.capacity=Number(n.value);dirty()});l.append(n);return l}));
 editor();return run();
}
function closureEditor(){
 options($('closed'),[['','Choose a slot'],...slotPairs.map(([v,name])=>[v,(draft.blocked.includes(Number(v))?'Reopen ':'Close ')+name]),...(draft.blocked.length?[['clear','Reopen all slots']]:[])],'');
 $('closure-summary').textContent=draft.blocked.length?'Closed: '+draft.blocked.slice().sort((a,b)=>a-b).map(slotName).join('; '):'No closed slots.';
}
function dirty(){cancelImport();stopSearch();stale=true;$('dirty').textContent='Unapplied changes. Run both solvers.';$('export').disabled=true;$('export-csv').disabled=true;if(results)draw()}
function editor(){
 const c=draft.courses.find(x=>x.id===$('course').value),original=base.courses.find(x=>x.id===c.id);
 $('course-info').textContent=c.teacher+' · '+c.cohort+' · '+c.size+' seats. Preferred: '+c.preferred.map(slotName).join(', ');
 options($('lock'),[['','Original availability'],...original.allowed.map(s=>[String(s),slotName(s)])],c.allowed.length===1&&original.allowed.length!==1?String(c.allowed[0]):'');
}
let completeSearch=null;
function stopSearch(){
 if(activeWorker){activeWorker.terminate();activeWorker=null;const finish=completeSearch;completeSearch=null;finish?.(false)}
 $('cancel').hidden=true;$('solve').disabled=false
}
function run(){
 stopSearch();stale=true;$('export').disabled=true;$('export-csv').disabled=true;
 const snapshot=structuredClone(draft),budget=Number($('budget').value)
 try{validate(snapshot)}catch(e){$('dirty').textContent=e.message;if(results)draw();return Promise.resolve(false)}
 $('dirty').textContent='Solving in the background. You can cancel or edit constraints.'
 $('cancel').hidden=false;$('solve').disabled=true;
 if(results)draw();else $('status').textContent='Computing first timetable...';
 return new Promise(resolve=>{
  let worker;
  try{worker=new Worker(new URL('./src/solver-worker.mjs',import.meta.url),{type:'module'})}catch(e){
   $('dirty').textContent='Could not start browser solver. Serve the project over HTTP(S) and retry.';$('cancel').hidden=true;$('solve').disabled=false;resolve(false);return
  }
  activeWorker=worker;completeSearch=resolve
  const finish=(success,message,next)=>{
   if(worker!==activeWorker)return;
   worker.terminate();activeWorker=null;completeSearch=null;$('cancel').hidden=true;$('solve').disabled=false
   if(success){problem=snapshot;results=next;solvedBudget=budget;stale=false;$('export').disabled=false;$('dirty').textContent='Schedule updated. Hard constraints audited.';$('exact-tab').disabled=false;$('greedy-tab').disabled=false;draw()}
   else{$('dirty').textContent=message;if(results)draw();else $('status').textContent=message}
   resolve(success)
  }
  worker.onmessage=({data})=>data.ok?finish(true,'',data.results):finish(false,data.error)
  worker.onerror=()=>finish(false,'Could not run browser solver. Reload or retry.')
  worker.postMessage({problem:snapshot,budget})
 })
}
$('cancel').addEventListener('click',()=>{stopSearch();stale=true;$('dirty').textContent='Search cancelled. Run both solvers to retry.';if(results)draw();else $('status').textContent='Search cancelled.'})
const statusText={optimal:'Optimal schedule',feasible:'Feasible schedule',incomplete:'Incomplete first-fit',infeasible:'Proven infeasible','budget-feasible':'Budget reached · feasible','budget-incomplete':'Budget reached · unknown'};
function draw(){
 const result=results[mode],total=problem.courses.length,as=result.assignments,missing=problem.courses.filter(c=>!as.some(a=>a.course===c.id)),errors=audit(problem,as);
 $('export-csv').disabled=stale||as.length!==total||errors.length>0;
 $('exact-tab').setAttribute('aria-pressed',String(mode==='exact'));$('greedy-tab').setAttribute('aria-pressed',String(mode==='greedy'));
 $('status').replaceChildren(el('b',statusText[result.status]),el('span',as.length+'/'+total+' placed'),el('span',errors.length?errors.length+' violations':'0 hard violations'),el('span',as.length===total?result.penalty+' preference miss'+(result.penalty===1?'':'es'):'Partial schedule, not a solution'));if(stale)$('status').prepend(el('strong','Previous result (draft not applied)','warning'));
 const cal=$('calendar');cal.replaceChildren(el('div','Time','day'),...DAYS.map(d=>el('div',d,'day')));
 for(let t=0;t<4;t++){cal.append(el('div',TIMES[t],'time'));for(let d=0;d<5;d++){const s=d*4+t,cell=el('div',undefined,'cell');cell.setAttribute('aria-label',slotName(s));if(problem.blocked.includes(s)){cell.classList.add('is-closed');cell.textContent='Closed'}for(const a of as.filter(x=>x.slot===s)){const c=problem.courses.find(x=>x.id===a.course),r=problem.rooms.find(x=>x.id===a.room),b=el('button',c.title,'block'+(a.cost?' off':'')),color=colors[problem.courses.indexOf(c)%colors.length];b.style.setProperty('--accent',color[0]);b.style.setProperty('--tint',color[1]);b.append(el('small',r.label+' · '+c.cohort));b.setAttribute('aria-label',c.title+' '+slotName(s));b.addEventListener('click',()=>{selected=c.id;inspect()});cell.append(b)}cal.append(cell)}}
 const comp=$('comparison'),table=el('table');const labels=['Status','Placed','Preference misses¹','Search nodes²','Candidate checks','Branches pruned'];
 const values=m=>{const x=results[m];return [statusText[x.status],x.assignments.length+'/'+total,x.assignments.length===total?String(x.penalty):'—',m==='exact'?x.nodes:'—',x.checks,m==='exact'?x.pruned:'—']};
 const v1=values('greedy'),v2=values('exact');for(const row of [['Metric','Greedy','Exact'],...labels.map((l,i)=>[l,v1[i],v2[i]])]){const tr=el('tr');row.forEach(v=>tr.append(el(row[0]==='Metric'?'th':'td',String(v))));table.append(tr)}
 comp.replaceChildren(table,el('p','¹ One point per missed preferred slot; incomplete schedules are not comparable. ² Exact recursive states visited; checks count candidate compatibility tests.','muted'));
 if(missing.length)comp.append(el('p','Unplaced: '+missing.map(c=>c.title).join(', '),'warning muted'));
 inspect();
 renderImpact();
}
function inspect(){
 const result=results[mode],c=problem.courses.find(x=>x.id===selected)||problem.courses[0],a=result.assignments.find(x=>x.course===c.id),box=$('inspection');selected=c.id;
 const restoreFocus=box.contains(document.activeElement)&&document.activeElement?.matches('select');
 const sel=el('select');sel.setAttribute('aria-label','Inspect result session');options(sel,problem.courses.map(c=>[c.id,c.title]),c.id);sel.addEventListener('change',()=>{selected=sel.value;inspect()});
 box.replaceChildren(sel,el('p',c.teacher+' · '+c.cohort+' · '+c.size+' seats'));
 box.append(el('p',a?'Placed: '+slotName(a.slot)+' · '+problem.rooms.find(r=>r.id===a.room).label:'Not placed in this result.',a?'good':'warning'));
 if(a)box.append(el('span',a.cost?'Non-preferred (+1)':'Preference satisfied (+0)','pill'));
 if(restoreFocus)sel.focus();
 const reasons=explain(problem,c,result.assignments);
 box.append(el('p','Candidate rejection reasons against displayed assignments (counts can overlap):'));
 if(reasons.length)for(const [r,n] of reasons)box.append(el('span',r+' · '+n,'pill'));else box.append(el('span','No conflicts detected','pill'));
}
// Memory-only baseline: constraints may change, but course identity cannot.
let baseline=null, report='';
const methodLabel=m=>m==='exact'?'Exact':'Greedy';
function renderImpact(){
 const result=results?.[mode], complete=!stale && result && !audit(problem,result.assignments).length && result.assignments.length===problem.courses.length && ['optimal','feasible','budget-feasible'].includes(result.status);
 const summary=$('impact-summary'), list=$('impact-changes');
 $('pin').disabled=Boolean(baseline)||!complete;$('unpin').disabled=!baseline;$('impact-download').disabled=true;
 list.replaceChildren();report='';
 if(!baseline){summary.textContent=complete?'No baseline pinned. You can pin this '+methodLabel(mode)+' timetable.':'Pinning requires a current, complete, conflict-free timetable.';return}
 const name=baseline.problem.name+' · '+methodLabel(baseline.method)+' ('+statusText[baseline.result.status]+')';
 if(stale){summary.textContent='Baseline kept: '+name+'. Run the current draft to compare.';return}
 if(!complete){summary.textContent='Baseline kept: '+name+'. No change list: the displayed result is incomplete.';return}
 const difference=compareTimetables(baseline,{problem,result});
 summary.textContent='Baseline: '+name+' → '+methodLabel(mode)+' ('+statusText[result.status]+'). '+difference.changes.length+' moved · '+difference.unchanged+' unchanged.';
 const lines=difference.changes.map(c=>{
   const title=c.title+' ['+c.id+'] · '+c.kind;
   const li=el('li');li.append(el('strong',title),el('span',c.before+' → '+c.after));list.append(li);
   return title+'\n  '+c.before+' → '+c.after;
 });
 report=[problem.name,summary.textContent,...lines,'Comparison of these two schedules only; the solver does not minimize moves.'].join('\n');
 $('impact-download').disabled=false;
}
$('pin').addEventListener('click',()=>{
 if(stale||baseline||$('pin').disabled)return;
 baseline={problem:structuredClone(problem),result:structuredClone(results[mode]),method:mode};
 renderImpact();$('unpin').focus();
});
$('unpin').addEventListener('click',()=>{baseline=null;renderImpact();if(!$('pin').disabled)$('pin').focus()});
$('impact-download').addEventListener('click',()=>{
 if(!report||stale)return;
 const url=URL.createObjectURL(new Blob([report+'\n'],{type:'text/plain;charset=utf-8'})),a=el('a');
 a.href=url;a.download='timeweave-changes.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
options($('scenario'),Object.entries(scenarios).map(([k,v])=>[k,v.name]),'campus');
$('scenario').addEventListener('change',load);$('reset').addEventListener('click',load);
$('course').addEventListener('change',editor);$('budget').addEventListener('change',dirty);
$('closed').addEventListener('change',()=>{const action=$('closed').value;if(!action)return;draft.blocked=editClosures(draft.blocked,action);closureEditor();dirty()});
$('lock').addEventListener('change',()=>{const c=draft.courses.find(c=>c.id===$('course').value);c.allowed=$('lock').value===''?[...base.courses.find(x=>x.id===c.id).allowed]:[Number($('lock').value)];dirty()});
$('solve').addEventListener('click',run);for(const m of ['exact','greedy'])$(m+'-tab').addEventListener('click',()=>{mode=m;draw()});
$('export').addEventListener('click',()=>{const url=URL.createObjectURL(new Blob([JSON.stringify({schemaVersion:1,exactNodeBudget:solvedBudget,problem,results},null,2)],{type:'application/json'}));const a=el('a');a.href=url;a.download='timeweave-results.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});
$('export-csv').addEventListener('click',()=>{
 if(stale)return;
 const csv=scheduleCSV(problem,results[mode],mode),url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
 const a=el('a');a.href=url;a.download='timeweave-'+mode+'-schedule.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
$('import-file').addEventListener('change',async()=>{
 const file=$('import-file').files[0];if(!file)return;
 const epoch=++importEpoch;readingImport=true;$('import-file').value='';$('import-status').textContent='Reading problem...';
 try{
  if(file.size>128000)throw Error('Choose a JSON file under 128 KB.');
  const raw=await file.text();if(epoch!==importEpoch)return;const parsed=parseProblem(raw);readingImport=false;custom=parsed;
  options($('scenario'),[...Object.entries(scenarios).map(([k,v])=>[k,v.name]),['custom',custom.name]],'custom');
  const operation=load(),loadedEpoch=importEpoch;
  $('import-status').textContent='Imported problem. Solving locally...';
  const solved=await operation;if(loadedEpoch===importEpoch)$('import-status').textContent=solved?'Imported and recomputed locally.':'Imported problem; no current result. Run again.';
 }catch(e){if(epoch===importEpoch){readingImport=false;$('import-status').textContent=e.message}}
});
load();
