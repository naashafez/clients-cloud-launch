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
  function mergeWorkspace(base,local,remote){
    const conflicts=[], missing=Symbol('missing');
    const eq=(a,b)=>a===b||(a!==missing&&b!==missing&&JSON.stringify(a)===JSON.stringify(b));
    const obj=x=>x!==missing&&x!==null&&typeof x==='object'&&!Array.isArray(x);
    const keyed=x=>Array.isArray(x)&&x.every(v=>obj(v)&&typeof v.id==='string')&&new Set(x.map(v=>v.id)).size===x.length;
    function merge(b,l,r,path){
      if(eq(l,r))return l;if(eq(l,b))return r;if(eq(r,b))return l;
      if(obj(b)&&obj(l)&&obj(r)){const out=Object.create(null);for(const k of new Set([...Object.keys(b),...Object.keys(l),...Object.keys(r)])){const val=merge(Object.hasOwn(b,k)?b[k]:missing,Object.hasOwn(l,k)?l[k]:missing,Object.hasOwn(r,k)?r[k]:missing,path+'.'+k);if(val!==missing)out[k]=val;}return out;}
      if(keyed(b)&&keyed(l)&&keyed(r)){const maps=[b,l,r].map(a=>new Map(a.map(x=>[x.id,x])));const out=[];for(const id of new Set([...l,...r,...b].map(x=>x.id))){const v=merge(...maps.map(m=>m.has(id)?m.get(id):missing),path+'['+id+']');if(v!==missing)out.push(v);}return out;}
      conflicts.push(path);return l;
    }
    const decode=(v,k)=>{if(v===null&&['clients_v1','route_plans_v2'].includes(k))return [];if(v===null&&k==='places_catstyle')return {};if(v!==null&&['clients_v1','route_plans_v2','places_catstyle'].includes(k))return JSON.parse(v);return v;};
    const values=Object.create(null);for(const k of Object.keys(base.values)){const v=merge(...[base,local,remote].map(p=>decode(p.values[k],k)),'values.'+k);values[k]=typeof v==='object'&&v!==null?JSON.stringify(v):v;}
    const media=merge(base.media,local.media,remote.media,'media').sort((a,b)=>a.id.localeCompare(b.id));
    // Do not merge a deleted visit/site with newly added attachments.
    const sites=JSON.parse(values.clients_v1||'[]'), byId=new Map(sites.map(p=>[p.id,p]));
    for(const m of media){if(m.placeId&&!byId.has(m.placeId))conflicts.push('media.'+m.id+'.placeId');else if(m.visitId&&!byId.get(m.placeId)?.visits?.some(v=>v.id===m.visitId))conflicts.push('media.'+m.id+'.visitId');}
    return {payload:{version:1,values,media},conflicts};
  }
  const api={heads,valid,syncDecision,mergeWorkspace}; if(typeof module!=='undefined')module.exports=api;else root.CloudCore=api;
})(globalThis);
