// Finds openly licensed photos on Wikimedia Commons for the kinds of scripts/demo-photos/photos.json that have none yet,
// and writes them as candidates (scripts/demo-photos/candidates.json) with a contact sheet to look at
// (outputs/demo-photos/sheet-<kind>.jpg). A person picks four of each into photos.json; nothing goes live from here.
// Only CC0, public domain, CC BY and CC BY-SA; at least 1280 px wide, wider than tall.
// Usage: node scripts/demo-photos/pick-commons.mjs   (needs network to commons.wikimedia.org and ImageMagick)
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';

const SEARCH={
 resort:['recreation base Kazakhstan','holiday cottage wooden lake','glamping cottages','Burabay cottages'],
 loft:['loft space exposed brick','industrial interior event venue','coworking loft interior','converted warehouse interior'],
 photostudio:['photo studio backdrop lights','photography studio interior','photo studio white background'],
 karaoke_room:['karaoke room interior sofa','KTV room','karaoke private room','karaoke booth'],
 field:['futsal pitch indoor','indoor football hall artificial turf','five-a-side football pitch','artificial turf football pitch'],
 gameclub:['computer club gaming room','esports arena computers','gaming room PCs','internet cafe computers'],
 carwash:['car wash bay interior','self-service car wash bay','car wash foam','automatic car wash tunnel'],
 carservice:['car lift garage workshop','auto service station interior','car service center lift','automobile repair shop interior'],
 detailing:['car polishing','car detailing studio','car wax polishing machine','car interior vacuum cleaning'],
};
const UA={'user-agent':'ai-arenda-demo-photos/1.0 (https://github.com/NIgan1989/ai_arenda)'};
const FREE=/^(cc0|public domain|pd|cc by(-sa)? \d(\.\d)?( [a-z]+)?)$/i;
const BAD=/logo|map|diagram|plan|svg|drawing|poster|advert|screenshot|flag|icon|sign\b/i;
const strip=html=>String(html||'').replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim();
const photos=JSON.parse(readFileSync(new URL('./photos.json',import.meta.url),'utf8'));
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function search(q){
 const url='https://commons.wikimedia.org/w/api.php?'+new URLSearchParams({action:'query',format:'json',generator:'search',gsrsearch:q+' filetype:bitmap',gsrnamespace:'6',gsrlimit:'40',prop:'imageinfo',iiprop:'url|size|extmetadata',iiurlwidth:'1280'});
 for(let i=1;i<=4;i++){const r=await fetch(url,{headers:UA});if(r.ok)return Object.values((await r.json())?.query?.pages||{}).sort((a,b)=>a.index-b.index);await pause(3000*i);}
 return [];
}
const out={},dir='outputs/demo-photos';mkdirSync(dir,{recursive:true});
for(const [kind,queries] of Object.entries(SEARCH)){
 if(photos.kinds[kind]?.length)continue;
 const seen=new Set(),list=[];
 for(const q of queries){
  for(const p of await search(q)){
   const i=p.imageinfo?.[0],m=i?.extmetadata||{},license=strip(m.LicenseShortName?.value);
   if(!i||seen.has(p.pageid)||!FREE.test(license)||/nc|nd/i.test(license)||i.width<1280||i.width<i.height*1.1||BAD.test(p.title))continue;
   seen.add(p.pageid);
   list.push({id:'commons:'+p.pageid,url:i.thumburl||i.url,license,creator:strip(m.Artist?.value).slice(0,120)||'unknown',source:'wikimedia',page:i.descriptionurl,title:p.title,query:q});
  }
  await pause(1000);
 }
 out[kind]=list.slice(0,12);
 // A sheet of the candidates with their numbers, to choose from by eye.
 const tiles=[];
 for(const [n,c] of out[kind].entries()){
  const f=`${dir}/${kind}-${n}.jpg`;
  // The 1280 px copy, the size Commons keeps ready: other sizes are often refused to scripts.
  try{let r;for(let i=1;i<=3;i++){r=await fetch(c.url,{headers:UA});if(r.ok||r.status<429)break;await pause(5000*i);}if(!r.ok){console.log('not fetched',r.status,c.title);continue;}writeFileSync(f+'.src',Buffer.from(await r.arrayBuffer()));
   execFileSync('convert',[f+'.src[0]','-resize','320x200^','-gravity','center','-extent','320x200','-gravity','north','-fill','yellow','-undercolor','#000a','-pointsize','22','-annotate','+0+4',String(n),f]);tiles.push(f);}catch{}
  await pause(1500);
 }
 if(tiles.length)execFileSync('montage',[...tiles,'-tile','4x','-geometry','+4+4','-background','#222',`${dir}/sheet-${kind}.jpg`]);
 console.log(kind,out[kind].length,'candidates');
}
writeFileSync(new URL('./candidates.json',import.meta.url),JSON.stringify(out,null,1)+'\n');
