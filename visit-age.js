(function(root){
'use strict';
function day(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;const t=Date.parse(s+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s?t:null;}
function info(p,today){const now=day(today);if(now===null)throw Error('Invalid current date');const ds=(p.visits||[]).filter(v=>v&&day(v.date)!==null&&day(v.date)<=now).map(v=>v.date).sort();const date=ds.at(-1)||null;return {date,days:date===null?null:(now-day(date))/86400000};}
function compare(a,b,today){const x=info(a,today).days,y=info(b,today).days;return x===null?(y===null?0:-1):y===null?1:y-x;}
const api={info,compare};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ClientsVisitAge=api;
})(globalThis);
