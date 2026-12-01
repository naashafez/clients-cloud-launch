(function(root){'use strict';
const iterations=600000,enc=new TextEncoder();
const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
const unhex=s=>Uint8Array.from(s.match(/../g),x=>parseInt(x,16));
async function derive(pass,salt){const k=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveBits']);return hex(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations},k,256)));}
async function create(pass){if(typeof pass!=='string'||pass.length<12)throw Error('Use at least 12 characters');const salt=crypto.getRandomValues(new Uint8Array(16));return JSON.stringify({v:1,kdf:'PBKDF2-SHA256',iterations,salt:hex(salt),hash:await derive(pass,salt)});}
async function verify(pass,saved){try{const v=JSON.parse(saved);if(v.v!==1||v.kdf!=='PBKDF2-SHA256'||v.iterations!==iterations||!/^[0-9a-f]{32}$/.test(v.salt)||!/^[0-9a-f]{64}$/.test(v.hash))return false;const h=await derive(pass,unhex(v.salt));let diff=0;for(let i=0;i<h.length;i++)diff|=h.charCodeAt(i)^v.hash.charCodeAt(i);return diff===0;}catch{return false;}}
const api={create,verify};if(typeof module!=='undefined')module.exports=api;else root.ClientsLocalLock=api;
})(globalThis);
