/* Immutable revision graph; no last-writer-wins. */
(function(root){
  function heads(events){
    const groups = new Map();
    for(const e of events){if(!groups.has(e.recordId))groups.set(e.recordId,[]);groups.get(e.recordId).push(e);}
    return [...groups].map(([id,rows])=>{const superseded=new Set(rows.flatMap(e=>e.parents));return {id,heads:rows.filter(e=>!superseded.has(e.id)).sort((a,b)=>b.at.localeCompare(a.at)||a.id.localeCompare(b.id))};});
  }
  function valid(e){return e&&e.schema===1&&typeof e.id==='string'&&typeof e.recordId==='string'&&Array.isArray(e.parents)&&e.parents.every(p=>typeof p==='string'&&p!==e.id)&&typeof e.at==='string'&&typeof e.name==='string'&&typeof e.note==='string'&&Array.isArray(e.media)&&e.media.every(m=>m&&typeof m.id==='string'&&typeof m.name==='string'&&typeof m.type==='string'&&Number.isFinite(m.size))&&typeof e.deleted==='boolean';}
  function syncDecision({base,hash,empty,heads}){const changed=base?hash!==base.hash:!empty;if(heads.length>1)return 'conflict';if(changed){if(heads.length&&!heads.some(e=>e.id===base?.id))return 'conflict';if(base&&!heads.length)return 'missing';return 'push';}if(heads.length===1&&heads[0].id!==base?.id)return 'pull';if(base&&!heads.length)return 'missing';return 'idle';}
  // Three-way merge: immutable IDs, deletion versus edit is a conflict.
  function mergeWorkspace(base,local,remote,choices={}){
    const conflicts=[], details=[], missing=Symbol('missing');
    const stable=x=>Array.isArray(x)?x.map(stable):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
    const eq=(a,b)=>a===b||(a!==missing&&b!==missing&&JSON.stringify(stable(a))===JSON.stringify(stable(b)));
    const display=x=>x===missing?{missing:true}:{value:x};
    const obj=x=>x!==missing&&x!==null&&typeof x==='object'&&!Array.isArray(x);
    const keyed=x=>Array.isArray(x)&&x.every(v=>obj(v)&&typeof v.id==='string')&&new Set(x.map(v=>v.id)).size===x.length;
    function merge(b,l,r,path){
      if(eq(l,r))return l;if(eq(l,b))return r;if(eq(r,b))return l;
      if(/^media\[[^\]]+\]$/.test(path)){if(Object.hasOwn(choices,path)&&['local','remote'].includes(choices[path]))return choices[path]==='local'?l:r;conflicts.push(path);details.push({path,base:display(b),local:display(l),remote:display(r)});return l;}
      if(obj(b)&&obj(l)&&obj(r)){const out=Object.create(null);for(const k of new Set([...Object.keys(b),...Object.keys(l),...Object.keys(r)])){const val=merge(Object.hasOwn(b,k)?b[k]:missing,Object.hasOwn(l,k)?l[k]:missing,Object.hasOwn(r,k)?r[k]:missing,path+'.'+k);if(val!==missing)out[k]=val;}return out;}
      if(path==='values.places_cats'&&[b,l,r].every(a=>Array.isArray(a)&&a.every(x=>typeof x==='string'))){return [...new Set([...l,...r])].filter(x=>b.includes(x)?l.includes(x)&&r.includes(x):l.includes(x)||r.includes(x));}
      if(keyed(b)&&keyed(l)&&keyed(r)){const maps=[b,l,r].map(a=>new Map(a.map(x=>[x.id,x])));const out=[];for(const id of new Set([...l,...r,...b].map(x=>x.id))){const v=merge(...maps.map(m=>m.has(id)?m.get(id):missing),path+'['+id+']');if(v!==missing)out.push(v);}return out;}
      if(Object.hasOwn(choices,path)&&['local','remote'].includes(choices[path]))return choices[path]==='local'?l:r;
      conflicts.push(path);details.push({path,base:display(b),local:display(l),remote:display(r)});return l;
    }
    const decode=(v,k)=>{if(v===null&&['clients_v1','route_plans_v2'].includes(k))return [];if(v===null&&k==='places_catstyle')return {};if(v!==null&&['clients_v1','route_plans_v2','places_catstyle','places_cats'].includes(k)){const a=JSON.parse(v);if(k==='clients_v1')return a.map(p=>({...p,visits:p.visits||[],followUps:p.followUps||[],schedules325:p.schedules325||[],scheduleActions325:p.scheduleActions325||[]}));return a;}return v;};
    const values=Object.create(null);for(const k of Object.keys(base.values)){const raw=[base,local,remote].map(p=>p.values[k]);if(raw[1]===raw[2]||raw[2]===raw[0]){values[k]=raw[1];continue;}if(raw[1]===raw[0]){values[k]=raw[2];continue;}const v=merge(...raw.map(x=>decode(x,k)),'values.'+k);values[k]=typeof v==='object'&&v!==null?JSON.stringify(v):v;}
    const media=[...merge(base.media,local.media,remote.media,'media')].sort((a,b)=>a.id.localeCompare(b.id));
    // Do not merge a deleted visit/site with newly added attachments.
    const sites=JSON.parse(values.clients_v1||'[]'), byId=new Map(sites.map(p=>[p.id,p]));
    for(const m of media){if(m.placeId&&!byId.has(m.placeId))conflicts.push('media.'+m.id+'.placeId');else if(m.visitId&&!byId.get(m.placeId)?.visits?.some(v=>v.id===m.visitId))conflicts.push('media.'+m.id+'.visitId');}
    if(typeof values.places_cats==='string'){const present=new Set(JSON.parse(values.places_cats));const known=new Set([base,local,remote].flatMap(p=>typeof p.values.places_cats==='string'?JSON.parse(p.values.places_cats):[]));for(const site of sites)if(site.category&&known.has(site.category)&&!present.has(site.category))conflicts.push('category-reference['+site.id+']');}
    return {payload:{version:1,values,media},conflicts,details};
  }
  function planMerge({events,headIds,baseId,local,empty=false,choices={},validate=x=>x}){
    const byId=new Map(events.map(e=>[e.id,e]));
    const memo=new Map(),visiting=new Set();
    function ancestors(id){if(memo.has(id))return memo.get(id);if(visiting.has(id)||!byId.has(id))throw Error('Incomplete or cyclic revision graph');visiting.add(id);const set=new Set([id]);for(const p of byId.get(id).parents)for(const x of ancestors(p))set.add(x);visiting.delete(id);memo.set(id,set);return set;}
    const payload=id=>validate(JSON.parse(byId.get(id).note));
    const stable=x=>Array.isArray(x)?x.map(stable):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
    const eq=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
    const fail=(reason,extra={})=>({ok:false,reason,...extra});
    if(!headIds.length)return fail('No remote revisions');
    try{
      const ids=[...new Set(headIds)].sort();ids.forEach(ancestors);
      let current=local, tips=baseId?[baseId]:[];
      if(baseId)ancestors(baseId);
      if(!tips.length){const match=ids.find(id=>eq(payload(id),local));if(match){tips=[match];}else if(empty){tips=[ids[0]];current=payload(ids[0]);}else return fail('No verified common ancestor for local data');}
      for(const id of ids){const remote=payload(id),right=ancestors(id),left=new Set(tips.flatMap(t=>[...ancestors(t)]));
        if(left.has(id))continue;
        if(eq(current,remote)){tips.push(id);continue;}
        const shared=[...left].filter(x=>right.has(x));
        const maximal=shared.filter(x=>!shared.some(y=>x!==y&&ancestors(y).has(x)));
        if(maximal.length!==1)return fail('Missing or ambiguous common ancestor',{remoteId:id});
        const selected=Object.fromEntries(Object.entries(choices).filter(([k])=>k.startsWith(id+'|')).map(([k,v])=>[k.slice(id.length+1),v]));
        const merged=mergeWorkspace(payload(maximal[0]),current,remote,selected);
        if(merged.conflicts.length)return fail('Conflicting fields',{remoteId:id,conflicts:merged.conflicts,details:merged.details});
        current=merged.payload;tips.push(id);
      }
      return {ok:true,payload:current};
    }catch(e){return fail(String(e.message||e));}
  }
  function diffSummary(base,local){
    const stable=x=>Array.isArray(x)?x.map(stable):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
    const eq=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
    const compare=(a,b)=>{const left=new Map(a.map(x=>[x.id,x])),right=new Map(b.map(x=>[x.id,x]));return [...new Set([...left.keys(),...right.keys()])].filter(id=>!eq(left.get(id),right.get(id))).length;};
    const sites=p=>JSON.parse(p.values.clients_v1||'[]');const plain=p=>{const {visits,followUps,...rest}=p;return rest;};const sub=(p,key)=>sites(p).flatMap(x=>(x[key]||[]).map(v=>({...v,id:JSON.stringify([x.id,v.id])})));
    const result={sites:compare(sites(base).map(plain),sites(local).map(plain)),visits:compare(sub(base,'visits'),sub(local,'visits')),followUps:compare(sub(base,'followUps'),sub(local,'followUps')),media:compare(base.media,local.media),settings:[...new Set([...Object.keys(base.values),...Object.keys(local.values)])].filter(k=>k!=='clients_v1'&&base.values[k]!==local.values[k]).length};
    return {...result,total:Object.values(result).reduce((a,b)=>a+b,0)};
  }
  const api={heads,valid,syncDecision,mergeWorkspace,planMerge,diffSummary}; if(typeof module!=='undefined')module.exports=api;else root.CloudCore=api;
})(globalThis);
