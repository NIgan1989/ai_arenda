// Writes the test places of scripts/demo-venues/demo-venues.sql into the live base (build: build-demo-venues.mjs).
// INSERT OR IGNORE with fixed ids: a second run changes nothing, and a place an owner has changed since stays as it is.
// The photos are given right after by scripts/demo-photos/seed-demo-photos.mjs (the workflow runs both).
// Usage: node scripts/demo-venues/seed-demo-venues.mjs   (CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_D1_DATABASE_ID)
import {readFileSync} from 'node:fs';

const token=process.env.CLOUDFLARE_API_TOKEN,account=process.env.CLOUDFLARE_ACCOUNT_ID,database=process.env.CLOUDFLARE_D1_DATABASE_ID;
if(!token||!account||!database){console.log('::error::CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_D1_DATABASE_ID are needed.');process.exit(1);}
const api=`https://api.cloudflare.com/client/v4/accounts/${account}/d1/database/${database}/query`;
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function sql(text){
 for(let i=1;;i++){const r=await fetch(api,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({sql:text})});
  const body=await r.json().catch(()=>null);if(r.ok&&body?.success)return body.result;
  if(i>=5||(r.status<500&&r.status!==429))throw Error('D1 answered '+r.status+': '+JSON.stringify(body?.errors||'').slice(0,300));await pause(5000*i);}
}
// The owners must be there: the places belong to the test owners of Pavlodar.
const owners=[...new Set(readFileSync(new URL('./demo-venues.sql',import.meta.url),'utf8').match(/a10e0000-0000-4000-8000-0770000001\d\d/g))];
const found=(await sql(`SELECT id FROM profiles WHERE id IN (${owners.map(o=>`'${o}'`).join(',')})`)).at(-1).results.length;
if(found!==owners.length){console.log(`::error::Only ${found} of ${owners.length} test owners are in the base.`);process.exit(1);}
const lines=readFileSync(new URL('./demo-venues.sql',import.meta.url),'utf8').split('\n').filter(l=>l.startsWith('INSERT'));
let written=0;const fresh=[];
for(let i=0;i<lines.length;i+=20){const part=lines.slice(i,i+20),results=await sql(part.join('\n'));
 results.forEach((r,j)=>{const n=Number(r.meta?.changes||0);written+=n;const id=/^INSERT OR IGNORE INTO properties\(.*?VALUES \('([^']+)'/.exec(part[j]||'')?.[1];if(n&&id)fresh.push(id);});}
// Shown only once the platform's approval is in (the base refuses it before), and only the places written just now:
// a place an owner has since hidden or archived stays as the owner left it.
if(fresh.length)await sql(`UPDATE properties SET published=1 WHERE id IN (${fresh.map(id=>`'${id}'`).join(',')}) AND published=0 AND archived_at IS NULL`);
console.log(`${lines.length} rows, ${written} new, ${fresh.length} places shown`);
