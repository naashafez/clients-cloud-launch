const assert=require('node:assert/strict');const {planMerge,mergeWorkspace,diffSummary,heads}=require('./core');
const keys=['clients_v1','places_cats','places_catstyle','route_plans_v2','profile_name','profile_email','app_name','app_lang','v3_calendar_id'];
const ws=(sites,media=[],extra={})=>({version:1,values:{...Object.fromEntries(keys.map(k=>[k,null])),clients_v1:JSON.stringify(sites),places_cats:JSON.stringify(['service']),...extra},media});
const site=(id,visits=[],extra={})=>({id,name:'Site '+id,lat:20,lng:40,category:'service',visits,followUps:[],...extra});
const visit=(id,note=id)=>({id,date:'2026-12-08',note});
const ev=(id,parents,payload)=>({id,parents,note:JSON.stringify(payload),schema:1,recordId:'workspace',at:'2026-12-08T00:00:00Z',name:id,media:[],deleted:false});
const ps=p=>JSON.parse(p.values.clients_v1);
const a=Array.from({length:15},(_,i)=>site('s'+i,[visit('v'+i)]));
const b=a.map((x,i)=>i===0?{...x,visits:[...x.visits,visit('b-extra')]}:x);
const c=[...a,...Array.from({length:6},(_,i)=>site('new'+i,[visit('new-v'+i)]))].map((x,i)=>i===2?{...x,visits:[...x.visits,...Array.from({length:4},(_,i)=>visit('c-extra'+i))]}:x);
const l=c.map((x,i)=>i===1?{...x,visits:[...x.visits,visit('local-extra')]}:x);
const evs=[ev('a',[],ws(a)),ev('b',['a'],ws(b)),ev('c',['a'],ws(c))];
let r=planMerge({events:evs,headIds:['c','b'],baseId:'a',local:ws(l)});
assert(r.ok,JSON.stringify(r));assert.equal(ps(r.payload).length,21);assert.equal(ps(r.payload).reduce((n,p)=>n+p.visits.length,0),27);assert(ps(r.payload)[0].visits.some(v=>v.id==='b-extra'));assert(ps(r.payload)[1].visits.some(v=>v.id==='local-extra'));assert.deepEqual(r,planMerge({events:evs,headIds:['b','c'],baseId:'a',local:ws(l)}));
// Shared ancestor for later branches, with one local edit unrelated to either cloud branch.
const x=site('x',[visit('v')]);const A=ws([x]);const B=ws([{...x,name:'B'}]);const C=ws([{...x,name:'B',address:'C'}]);const D=ws([{...x,name:'D'}]);
let graph=[ev('a',[],A),ev('b',['a'],B),ev('c',['b'],C),ev('d',['b'],D)];r=planMerge({events:graph,headIds:['c','d'],baseId:'a',local:ws([{...x,phone:'123'}])});assert(r.ok,JSON.stringify(r));assert.equal(ps(r.payload)[0].name,'D');assert.equal(ps(r.payload)[0].address,'C');assert.equal(ps(r.payload)[0].phone,'123');
// Real conflict, explicit choice only for the changed field, other visits kept.
const remote=ws([{...x,visits:[visit('v','remote'),visit('remote-new')]}]);const local=ws([{...x,visits:[visit('v','local'),visit('local-new')]}]);graph=[ev('a',[],A),ev('b',['a'],remote)];r=planMerge({events:graph,headIds:['b'],baseId:'a',local});assert(!r.ok);assert.equal(r.details.length,1);assert.equal(r.details[0].path,'values.clients_v1[x].visits[v].note');assert.equal(r.details[0].local.value,'local');assert.equal(r.details[0].remote.value,'remote');r=planMerge({events:graph,headIds:['b'],baseId:'a',local,choices:{'b|values.clients_v1[x].visits[v].note':'remote'}});assert(r.ok);assert.equal(ps(r.payload)[0].visits.length,3);assert.equal(ps(r.payload)[0].visits.find(v=>v.id==='v').note,'remote');
// Delete versus edit is a conflict; simple intentional deletion propagates.
assert(mergeWorkspace(A,ws([]),B).conflicts.length);assert.equal(ps(mergeWorkspace(A,ws([]),A).payload).length,0);
// Preserve disjoint follow-ups, category additions, and object-key ordering.
const F=ws([{...x,followUps:[{id:'f1',note:'1'}]}]);const G=ws([{...x,followUps:[{id:'f2',note:'2'}]}]);r=mergeWorkspace(A,F,G);assert.equal(r.conflicts.length,0);assert.equal(ps(r.payload)[0].followUps.length,2);
r=mergeWorkspace(A,ws([x],[],{places_cats:JSON.stringify(['service','left'])}),ws([x],[],{places_cats:JSON.stringify(['service','right'])}));assert.equal(r.conflicts.length,0);assert.deepEqual(JSON.parse(r.payload.values.places_cats),['service','left','right']);
const reordered={...x};delete reordered.name;reordered.name=x.name;assert.equal(mergeWorkspace(A,ws([reordered]),B).conflicts.length,0);
// Attachment descriptor is an indivisible value; deleting site and adding attachment stops.
const m={id:'m',placeId:'x',visitId:'v',hash:'a',type:'image/png',size:1};const ml={...m,hash:'l',size:2};const mr={...m,hash:'r',type:'image/jpeg'};r=mergeWorkspace(ws([x],[m]),ws([x],[ml]),ws([x],[mr]));assert.deepEqual(r.conflicts,['media[m]']);assert.equal(r.details.length,1);r=mergeWorkspace(ws([x],[m]),ws([x],[ml]),ws([x],[mr]),{'media[m]':'remote'});assert.deepEqual(r.payload.media,[mr]);assert(mergeWorkspace(A,ws([]),ws([x],[m])).conflicts.length);
// No proven common history: stop, never use a last writer or guess deletions.
assert(!planMerge({events:[ev('a',[],A),ev('b',[],B)],headIds:['a','b'],baseId:'a',local:A}).ok);
assert(!planMerge({events:[ev('b',['missing'],B)],headIds:['b'],baseId:'missing',local:A}).ok);
assert(!planMerge({events:[ev('a',['b'],A),ev('b',['a'],B)],headIds:['b'],baseId:'a',local:A}).ok);
assert(!planMerge({events:[ev('b',[],B)],headIds:['b'],local:A}).ok);
assert(planMerge({events:[ev('b',[],B)],headIds:['b'],local:B}).ok);
assert(planMerge({events:[ev('a',[],A),ev('b',['a'],B)],headIds:['b'],local:ws([]),empty:true}).ok);
// Multiple equally recent shared ancestors (criss-cross) require review.
const criss=[ev('a',[],A),ev('b',['a'],B),ev('c',['a'],C),ev('d',['b','c'],D),ev('e',['b','c'],A)];assert(!planMerge({events:criss,headIds:['d','e'],baseId:'d',local:D}).ok);
// Change counts separate site metadata, nested visits, follow-ups and media.
let diff=diffSummary(A,ws([{...x,visits:[...x.visits,visit('v2')],followUps:[{id:'f'}]}],[m]));assert.deepEqual(diff,{sites:0,visits:1,followUps:1,media:1,settings:0,total:3});assert.equal(diffSummary(A,A).total,0);assert.equal(diffSummary(A,B).sites,1);assert.equal(diffSummary(A,ws([])).visits,1);
console.log('40 sync reliability assertions passed (multi-head, field choice, deletion, media, graph and change counts)');
