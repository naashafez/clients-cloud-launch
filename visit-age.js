(function(root){
'use strict';
function day(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;const t=Date.parse(s+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s?t:null;}
// Dates are local calendar dates; recorded times are local wall-clock values.
// Never substitute creation/edit timestamps for an unknown visit time.
function time(s){return typeof s==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(s)?s:null;}
function clock(s){return s.length===5?s+':00':s;}
function info(p,today){const now=day(today);if(now===null)throw Error('Invalid current date');let date=null,latestTime=null;for(const v of (p.visits||[])){if(!v||day(v.date)===null||day(v.date)>now)continue;const t=time(v.time);if(date===null||v.date>date){date=v.date;latestTime=t;}else if(v.date===date&&t!==null&&(latestTime===null||clock(t)>clock(latestTime))){latestTime=t;}}return {date,days:date===null?null:(now-day(date))/86400000,time:latestTime};}
function compare(a,b,today,reverse=false){const x=info(a,today),y=info(b,today),dir=reverse?-1:1;if(x.date===null||y.date===null)return dir*(x.date===null?(y.date===null?0:-1):1);if(x.date!==y.date)return dir*(x.date<y.date?-1:1);if(x.time===null||y.time===null)return x.time===null?(y.time===null?0:1):-1;const xt=clock(x.time),yt=clock(y.time);return dir*(xt<yt?-1:xt>yt?1:0);}
function sortMode(v){return ['default','old','new','near','far'].includes(v)?v:'default';}
function compareMetric(a,b,reverse=false){const x=typeof a==='number'&&Number.isFinite(a),y=typeof b==='number'&&Number.isFinite(b);return !x?(!y?0:1):!y?-1:reverse?b-a:a-b;}
function boundedInt(v,fallback,min,max){if(v===null||v===undefined||String(v).trim()==='')return fallback;const n=Number(v);return Number.isInteger(n)&&n>=min&&n<=max?n:fallback;}
function matrixResults(items,count){if(!Array.isArray(items)||items.length!==count)throw Error('Invalid route matrix');const out=items.map(x=>x?.condition==='ROUTE_EXISTS'&&!x.error&&Number.isFinite(x.distanceMeters)&&x.distanceMeters>=0&&Number.isFinite(x.durationMillis)&&x.durationMillis>=0?{distanceMeters:x.distanceMeters,durationMillis:x.durationMillis}:null);if(count&&!out.some(Boolean))throw Error('No routes');return out;}
function largeMediaAllowed(policy,size,threshold,connection,override=false){return !policy||size<threshold||override||!!(connection&&connection.saveData!==true&&['wifi','ethernet'].includes(connection.type));}
function period(v){const n=Number(v);return [1,2,5,10,15,30,60].includes(n)?n:5;}
const api={info,compare,sortMode,compareMetric,boundedInt,matrixResults,largeMediaAllowed,period};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ClientsVisitAge=api;
})(globalThis);
