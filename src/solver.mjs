export const DAYS=['Monday','Tuesday','Wednesday','Thursday','Friday'], TIMES=['09:00','11:00','13:00','15:00'];
export const slotName=s=>DAYS[Math.floor(s/4)]+' '+TIMES[s%4];
const all=Array.from({length:20},(_,i)=>i);
const c=(id,title,teacher,cohort,size,preferred,allowed=all)=>({id,title,teacher,cohort,size,preferred,allowed});
const r=(id,label,capacity)=>({id,label,capacity});
const rooms=[r('N','North 101',36),r('S','Studio 204',24),r('H','Lecture hall',64)];
export const scenarios={
campus:{name:'Campus week',note:'Nine synthetic sessions, three rooms, overlapping cohorts.',rooms,courses:[c('AL','Algorithms','Nora','Year 2',32,[0,4,8]),c('DB','Databases','Ibrahim','Year 2',32,[13,17]),c('UX','Interaction design','Lina','Year 1',22,[8,12]),c('SE','Software engineering','Nora','Year 3',28,[0,1,4]),c('ML','Machine learning','Ibrahim','Year 3',28,[10,14]),c('ST','Statistics','Maya','Year 1',22,[6,10]),c('CN','Networks','Lina','Year 2',32,[0,4,8]),c('ET','Ethics','Maya','Year 3',28,[17,19]),c('AI','AI seminar','Nora','Year 1',22,[14,18])]},
trap:{name:'Greedy trap',note:'First-fit consumes the only slot available to a later course. Global search can recover.',rooms:[rooms[0]],courses:[c('AL','Algorithms','Nora','Year 2',32,[0],[0,1]),c('CN','Networks','Lina','Year 2',32,[0],[0]),c('ST','Statistics','Maya','Year 1',22,[4],[4,5])]},
impossible:{name:'Impossible clash',note:'Two sessions from the same cohort are locked to Monday 09:00. Extra rooms cannot remove that clash.',rooms,courses:[c('AL','Algorithms','Nora','Year 2',32,[0],[0]),c('CN','Networks','Lina','Year 2',32,[0],[0]),c('UX','Interaction design','Lina','Year 1',22,[4],[4,5])]}
};
export function validate(p){
 if(!p.rooms?.length||p.rooms.length>8||!p.courses?.length||p.courses.length>15)throw Error('Expected 1–8 rooms and 1–15 sessions.');
 for(const list of [p.rooms,p.courses])if(new Set(list.map(x=>x.id)).size!==list.length)throw Error('Duplicate IDs.');
 const slots=a=>Array.isArray(a)&&a.every(s=>Number.isInteger(s)&&s>=0&&s<20);
 if(!p.rooms.every(r=>Number.isInteger(r.capacity)&&r.capacity>0&&r.capacity<=999)||!p.courses.every(c=>Number.isInteger(c.size)&&c.size>0&&c.size<=999&&c.teacher&&c.cohort&&slots(c.allowed)&&slots(c.preferred))||!slots(p.blocked||[]))throw Error('Invalid constraints.');
}
// Imported problem files are untrusted. Ignore any previous results and normalize
// only the fields used by the scheduling model.
export function parseProblem(text){
 if(typeof text!=='string'||text.length>128000)throw Error('Choose a JSON file under 128 KB.');
 let value;
 try{value=JSON.parse(text)}catch{throw Error('Invalid JSON.')}
 const p=value?.problem??value;
 if(!p||!Array.isArray(p.rooms)||!Array.isArray(p.courses)||p.rooms.length>8||p.courses.length>15)throw Error('Expected a problem with rooms and courses.');
 const label=(s,max=100)=>typeof s==='string'&&s.trim().length>0&&s.length<=max;
 const id=s=>label(s,32)&&/^[A-Za-z0-9_-]+$/.test(s);
 const room=r=>r&&id(r.id)&&label(r.label)&&Number.isInteger(r.capacity)&&r.capacity>0&&r.capacity<=999;
 const course=c=>c&&id(c.id)&&label(c.title)&&label(c.teacher)&&label(c.cohort)&&Number.isInteger(c.size)&&c.size>0&&c.size<=999&&Array.isArray(c.allowed)&&Array.isArray(c.preferred)&&c.allowed.length<=20&&c.preferred.length<=20;
 if(!p.rooms.every(room)||!p.courses.every(course)||!Array.isArray(p.blocked??[])||(p.blocked??[]).length>20)throw Error('Invalid room, session or slot fields.');
 const result={name:label(p.name)?p.name:'Imported timetable',note:'Local JSON problem. Imported results are ignored and recomputed.',rooms:p.rooms.map(({id,label,capacity})=>({id,label,capacity})),courses:p.courses.map(({id,title,teacher,cohort,size,allowed,preferred})=>({id,title,teacher,cohort,size,allowed:[...new Set(allowed)],preferred:[...new Set(preferred)]})),blocked:[...new Set(p.blocked??[])]};
 validate(result);
 return result;
}
export function conflicts(c,a,d,b){return a.slot!==b.slot?[]:[a.room===b.room?'Room overlap':null,c.teacher===d.teacher?'Instructor overlap':null,c.cohort===d.cohort?'Cohort overlap':null].filter(Boolean)}
function setup(p){validate(p);return {by:Object.fromEntries(p.courses.map(c=>[c.id,c])),dom:Object.fromEntries(p.courses.map(c=>[c.id,[...new Set(c.allowed)].filter(s=>!p.blocked?.includes(s)).flatMap(slot=>p.rooms.filter(r=>r.capacity>=c.size).map(r=>({course:c.id,slot,room:r.id,cost:c.preferred.includes(slot)?0:1}))).sort((a,b)=>a.cost-b.cost||a.slot-b.slot||a.room.localeCompare(b.room))]))}}
const compatible=(a,assigned,by)=>assigned.every(b=>!conflicts(by[a.course],a,by[b.course],b).length);
const score=as=>as.reduce((s,a)=>s+a.cost,0);
export function greedy(p){const{by,dom}=setup(p);let checks=0;const assignments=[];for(const c of p.courses){const a=dom[c.id].find(x=>{checks++;return compatible(x,assignments,by)});if(a)assignments.push(a)}return {status:assignments.length===p.courses.length?'feasible':'incomplete',assignments,penalty:score(assignments),checks,nodes:p.courses.length,pruned:0}}
export function exact(p,budget=50000){
 if(!Number.isInteger(budget)||budget<1)throw Error('Invalid budget.');
 const{by,dom}=setup(p);let best=null,bc=Infinity,partial=[],nodes=0,checks=0,pruned=0,exhausted=false;
 function visit(left,assigned,cost){
 if(nodes>=budget){exhausted=true;return}nodes++;
 if(assigned.length>partial.length)partial=assigned.slice();
 if(!left.length){if(cost<bc){bc=cost;best=assigned.slice()}return}
 if(cost>=bc){pruned++;return}
 let selected,choices,lower=cost;
 for(const id of left){const opts=dom[id].filter(a=>{checks++;return compatible(a,assigned,by)});if(!opts.length){pruned++;return}lower+=opts[0].cost;if(!choices||opts.length<choices.length){selected=id;choices=opts}}
 if(lower>=bc){pruned++;return}
 for(const a of choices){if(cost+a.cost>=bc){pruned++;continue}visit(left.filter(id=>id!==selected),[...assigned,a],cost+a.cost);if(exhausted||bc===0)break}
 }
 visit(p.courses.map(c=>c.id),[],0);const assignments=best||partial;return {status:exhausted?(best?'budget-feasible':'budget-incomplete'):best?'optimal':'infeasible',assignments,penalty:score(assignments),nodes,checks,pruned}
}
export function audit(p,as){
 const {by,dom}=setup(p),errors=[],seen=new Set(),valid=[];
 if(!Array.isArray(as))return ['Assignments must be an array'];
 for(const a of as){
  if(!a||typeof a!=='object'||!Object.hasOwn(by,a.course)){errors.push('Invalid placement');continue}
  if(seen.has(a.course))errors.push('Duplicate course');seen.add(a.course);
  if(!dom[a.course].some(x=>x.slot===a.slot&&x.room===a.room))errors.push('Invalid placement');
  valid.push(a)
 }
 for(let i=0;i<valid.length;i++)for(let j=i+1;j<valid.length;j++)errors.push(...conflicts(by[valid[i].course],valid[i],by[valid[j].course],valid[j]));
 return errors
}
export function explain(p,c,as){const counts={};const add=x=>counts[x]=(counts[x]||0)+1;if(!c.allowed.length)add('No permitted slots');for(const slot of c.allowed){if(p.blocked?.includes(slot)){add('Closed time slot');continue}for(const r of p.rooms){if(r.capacity<c.size){add('Insufficient capacity');continue}for(const a of as)if(a.course!==c.id)for(const why of conflicts(c,{slot,room:r.id},p.courses.find(d=>d.id===a.course),a))add(why)}}return Object.entries(counts)}

/** Export only a complete independently audited timetable, never a partial result. */
export function scheduleCSV(p,result,method){
 if(!['greedy','exact'].includes(method)||!result||!['optimal','feasible','budget-feasible'].includes(result.status)||result.assignments?.length!==p.courses.length||audit(p,result.assignments).length)throw Error('Only a complete conflict-free timetable can be exported as CSV.');
 const escape=value=>{
  let text=String(value??'');
  if(/^[\s]*[=+@-]/.test(text.normalize('NFKC'))||/^[\s]*[\t\r\n]/.test(text))text="'"+text;
  return /[",\r\n]/.test(text)?'"'+text.replaceAll('"','""')+'"':text;
 };
 const rows=[['Course ID','Title','Instructor','Cohort','Room','Day','Time','Seats','Preference met','Method','Solver status']];
 for(const a of [...result.assignments].sort((a,b)=>a.slot-b.slot||a.room.localeCompare(b.room))){
  const course=p.courses.find(c=>c.id===a.course),room=p.rooms.find(r=>r.id===a.room);
  rows.push([course.id,course.title,course.teacher,course.cohort,room.label,DAYS[Math.floor(a.slot/4)],TIMES[a.slot%4],course.size,course.preferred.includes(a.slot)?'Yes':'No',method,result.status]);
 }
 return rows.map(r=>r.map(escape).join(',')).join('\r\n')+'\r\n';
}

/** Toggle a single closure without losing existing, independently chosen slots. */
export function editClosures(blocked,action){
 if(!Array.isArray(blocked)||blocked.some(s=>!Number.isInteger(s)||s<0||s>=20))throw Error('Invalid closure slots.');
 if(action==='clear')return [];
 if(!/^(?:[0-9]|1[0-9])$/.test(action))throw Error('Choose a valid time slot.');
 const slot=Number(action),next=new Set(blocked);
 if(next.has(slot))next.delete(slot);else next.add(slot);
 return [...next].sort((a,b)=>a-b);
}

/** Compare a pair of full timetables, each audited against its own constraints.
 * Matching uses stable IDs, never display names or solver assignment order.
 * The UI keeps comparisons inside one scenario; imported/reloaded problems reset it.
 */
export function compareTimetables(before, after) {
 const full = ({problem, result}) => result && ['optimal', 'feasible', 'budget-feasible'].includes(result.status)
   && result.assignments?.length === problem.courses.length && !audit(problem, result.assignments).length;
 if (!full(before) || !full(after)) throw Error('Both timetables must be complete and conflict-free.');
 const old = new Map(before.result.assignments.map(a => [a.course, a]));
 const next = new Map(after.result.assignments.map(a => [a.course, a]));
 if (old.size !== next.size || [...old.keys()].some(id => !next.has(id))) throw Error('Cannot compare different session sets.');
 const place = (problem, a) => slotName(a.slot) + ' · ' + problem.rooms.find(r => r.id === a.room).label + ' [' + a.room + ']';
 const changes = [];
 for (const course of after.problem.courses) {
   const a = old.get(course.id), b = next.get(course.id);
   const time = a.slot !== b.slot, room = a.room !== b.room;
   if (time || room) changes.push({id:course.id, title:course.title, kind:time && room ? 'Time and room' : time ? 'Time only' : 'Room only',
     before:place(before.problem,a), after:place(after.problem,b)});
 }
 return {total:old.size, unchanged:old.size-changes.length, changes};
}
