(function(root){
'use strict';
function day(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;const t=Date.parse(s+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s?t:null;}
function info(p,today){const now=day(today);if(now===null)throw Error('Invalid current date');const ds=(p.visits||[]).filter(v=>v&&day(v.date)!==null&&day(v.date)<=now).map(v=>v.date).sort();const date=ds.at(-1)||null;return {date,days:date===null?null:(now-day(date))/86400000};}
function compare(a,b,today){const x=info(a,today).days,y=info(b,today).days;return x===null?(y===null?0:-1):y===null?1:y-x;}
function sortMode(v){return ['default','old','new','near','far'].includes(v)?v:'default';}
function compareMetric(a,b,reverse=false){const x=typeof a==='number'&&Number.isFinite(a),y=typeof b==='number'&&Number.isFinite(b);return !x?(!y?0:1):!y?-1:reverse?b-a:a-b;}
function boundedInt(v,fallback,min,max){if(v===null||v===undefined||String(v).trim()==='')return fallback;const n=Number(v);return Number.isInteger(n)&&n>=min&&n<=max?n:fallback;}
function matrixResults(items,count){if(!Array.isArray(items)||items.length!==count)throw Error('Invalid route matrix');const out=items.map(x=>x?.condition==='ROUTE_EXISTS'&&!x.error&&Number.isFinite(x.distanceMeters)&&x.distanceMeters>=0&&Number.isFinite(x.durationMillis)&&x.durationMillis>=0?{distanceMeters:x.distanceMeters,durationMillis:x.durationMillis}:null);if(count&&!out.some(Boolean))throw Error('No routes');return out;}
function largeMediaAllowed(policy,size,threshold,connection,override=false){return !policy||size<threshold||override||!!(connection&&connection.saveData!==true&&['wifi','ethernet'].includes(connection.type));}
function period(v){const n=Number(v);return [1,2,5,10,15,30,60].includes(n)?n:5;}
const api={info,compare,sortMode,compareMetric,boundedInt,matrixResults,largeMediaAllowed,period};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ClientsVisitAge=api;
})(globalThis);
