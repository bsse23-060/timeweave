import test from 'node:test';import assert from 'node:assert/strict';import {scenarios,exact,greedy,audit,explain,parseProblem,scheduleCSV,editClosures,compareTimetables} from '../src/solver.mjs';
test('campus optimal and clean',()=>{const p=scenarios.campus,r=exact(p);assert.equal(r.status,'optimal');assert.equal(r.assignments.length,9);assert.equal(r.penalty,0);assert.deepEqual(audit(p,r.assignments),[])});
test('greedy trap demonstrates global advantage',()=>{const p=scenarios.trap,g=greedy(p),e=exact(p);assert.equal(g.status,'incomplete');assert.equal(g.assignments.length,2);assert.equal(e.status,'optimal');assert.equal(e.penalty,1);assert.deepEqual(audit(p,e.assignments),[])});
test('cohort clash proves infeasible',()=>{const p=scenarios.impossible,e=exact(p);assert.equal(e.status,'infeasible');assert.ok(explain(p,p.courses[1],greedy(p).assignments).some(([x])=>x==='Cohort overlap'))});
test('node cap is not proof of infeasibility',()=>assert.equal(exact(scenarios.campus,1).status,'budget-incomplete'));
test('capacity and closed slots enforced',()=>{const p=structuredClone(scenarios.trap);p.rooms[0].capacity=1;assert.equal(exact(p).status,'infeasible');p.rooms[0].capacity=36;p.blocked=[0];assert.equal(exact(p).status,'infeasible')});
test('audit detects overlaps and out-of-domain',()=>{const p=scenarios.campus;assert.ok(audit(p,[{course:'AL',room:'S',slot:0},{course:'CN',room:'S',slot:0}]).length>=3)});
test('exact objective equals independent exhaustive enumeration on 50 random tiny instances',()=>{let seed=91;const rnd=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)%n);for(let k=0;k<50;k++){const p={rooms:[{id:'A',capacity:20},{id:'B',capacity:40}],courses:Array.from({length:4},(_,i)=>({id:String(i),teacher:String(rnd(3)),cohort:String(rnd(3)),size:rnd(2)?15:30,allowed:[0,1,2].filter(()=>rnd(4)!==0),preferred:[rnd(3)]}))};let best=Infinity;function enumerate(i,as,cost){if(i===p.courses.length){best=Math.min(best,cost);return}const c=p.courses[i];for(const slot of c.allowed)for(const r of p.rooms){if(r.capacity<c.size||as.some(a=>a.slot===slot&&(a.room===r.id||a.teacher===c.teacher||a.cohort===c.cohort)))continue;enumerate(i+1,[...as,{slot,room:r.id,teacher:c.teacher,cohort:c.cohort}],cost+(c.preferred.includes(slot)?0:1))}}enumerate(0,[],0);const e=exact(p);assert.equal(e.status,best===Infinity?'infeasible':'optimal');if(best!==Infinity)assert.equal(e.penalty,best);assert.deepEqual(audit(p,e.assignments),[])}});

test('import roundtrip ignores stale results, preserves closures',()=>{
 const p=structuredClone(scenarios.trap);p.blocked=[18,19];
 const imported=parseProblem(JSON.stringify({problem:p,results:{exact:{status:'optimal',assignments:[]}}}));
 assert.deepEqual(imported.blocked,[18,19]);assert.equal(exact(imported).assignments.length,3);
});
test('import rejects malformed or oversized and out-of-domain data',()=>{
 const p=structuredClone(scenarios.trap);
 for(const input of ['{', 'null', '[]', 'x'.repeat(128001), JSON.stringify({...p,rooms:[null]}), JSON.stringify({...p,blocked:[20]}), JSON.stringify({...p,courses:[{...p.courses[0],allowed:[-1]}]})])assert.throws(()=>parseProblem(input));
});

test('solver rejects constraints outside the declared capacity bounds',()=>{
 const p=structuredClone(scenarios.campus);p.rooms[0].capacity=1000;
 assert.throws(()=>exact(p),/Invalid constraints/);
 p.rooms[0].capacity=36;p.courses[0].size=1000;
 assert.throws(()=>greedy(p),/Invalid constraints/);
})

test('audit treats malformed and prototype-shaped unknown course IDs as invalid, without throwing',()=>{
 const p=scenarios.campus;
 assert.deepEqual(audit(p,null),['Assignments must be an array']);
 for(const a of [null,{course:'constructor',slot:0,room:'H'},{course:'__proto__',slot:0,room:'H'},{course:'absent'}]){
  assert.ok(audit(p,[a]).includes('Invalid placement'));
 }
})

test('complete audited schedules export chronologically and preserve solver status',()=>{
 const p=structuredClone(scenarios.trap);p.courses[0].title='=2+2, section';
 const result=exact(p),csv=scheduleCSV(p,result,'exact');
 assert.ok(csv.includes(`"'=2+2, section"`));
 assert.equal(csv.trim().split('\r\n').length,4);
 assert.match(csv,/Monday,09:00,32,Yes,exact,optimal/);
 assert.throws(()=>scheduleCSV(p,greedy(p),'greedy'),/complete/);
 assert.throws(()=>scheduleCSV(p,{...result,assignments:[result.assignments[0],result.assignments[0],result.assignments[2]]},'exact'),/conflict-free/);
});

test('individual closure changes preserve existing closures, reopen and clear',()=>{
 const p=structuredClone(scenarios.trap);
 p.blocked=editClosures([18,19],'0');assert.deepEqual(p.blocked,[0,18,19]);assert.equal(exact(p).status,'infeasible');
 p.blocked=editClosures(p.blocked,'0');assert.deepEqual(p.blocked,[18,19]);assert.equal(exact(p).status,'optimal');
 p.blocked=editClosures(p.blocked,'clear');assert.deepEqual(p.blocked,[]);
 assert.throws(()=>editClosures([20],'1'));assert.throws(()=>editClosures([],'20'));assert.throws(()=>editClosures([],'1.5'));
});

test('impact matches stable course/room IDs, reports all move types and ignores assignment order',()=>{
 const courses=Array.from({length:4},(_,i)=>({id:'C'+i,title:'Lab',teacher:'T'+i,cohort:'G'+i,size:10,allowed:[0,1,2,3,4,5],preferred:[]}));
 const problem={courses,rooms:[{id:'A',label:'Studio',capacity:15},{id:'B',label:'Studio',capacity:15}]};
 const snap=(slots,rooms)=>({problem,result:{status:'feasible',assignments:slots.map((slot,i)=>({course:'C'+i,slot,room:rooms[i],cost:1})).reverse()}});
 const a=snap([0,1,2,3],['A','A','A','A']),b=snap([0,4,2,5],['A','A','B','B']);
 const stats=compareTimetables(a,b);
 assert.equal(stats.unchanged,1);
 assert.deepEqual(stats.changes.map(x=>[x.id,x.kind]),[['C1','Time only'],['C2','Room only'],['C3','Time and room']]);
 assert.match(stats.changes[1].before,/Studio \[A\]$/);assert.match(stats.changes[1].after,/Studio \[B\]$/);
 assert.equal(compareTimetables(a,a).changes.length,0);
});
test('impact audits each timetable against its own constraints; never certifies partials',()=>{
 const p=structuredClone(scenarios.campus),a={problem:p,result:exact(p)};
 const q={...p,blocked:[a.result.assignments[0].slot]},b={problem:q,result:exact(q)};
 assert.ok(compareTimetables(a,b).changes.length>0);
 assert.throws(()=>compareTimetables(b,{...a,problem:q}),/conflict-free/);
 assert.throws(()=>compareTimetables(a,{problem:q,result:exact(q,1)}),/complete/);
 const z=structuredClone(p);z.courses[0].id='other';
 assert.throws(()=>compareTimetables(a,{problem:z,result:exact(z)}),/session sets/);
});
