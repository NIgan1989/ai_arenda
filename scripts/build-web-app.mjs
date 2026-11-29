// Builds the mobile app for the browser and puts it into public/app, so the site serves the same screens as the phone app at /app.
// The mobile code is not changed: Expo exports it as it is, and only the asset paths are moved under /app.
// Usage: node scripts/build-web-app.mjs [--api https://site]  (mobile dependencies must be installed: cd mobile && npm ci)
import {execFileSync} from 'node:child_process';
import {cpSync,existsSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';

const root=resolve(import.meta.dirname,'..'),mobile=join(root,'mobile'),target=join(root,'public','app'),base='/app';
const arg=process.argv.indexOf('--api');
const api=(arg>0?process.argv[arg+1]:process.env.ARENDA_PUBLIC_URL||'https://ai-arenda.ai-arenda-kz.workers.dev').replace(/\/$/,'');
if(!/^https?:\/\/[^/]+$/.test(api))throw Error('--api must be an origin such as https://example.com');
if(!existsSync(join(mobile,'node_modules','expo')))throw Error('Install the mobile dependencies first: cd mobile && npm ci');

const out=mkdtempSync(join(tmpdir(),'aiqonaq-web-'));
try{
  execFileSync(process.execPath,[join(mobile,'node_modules','expo','bin','cli'),'export','--platform','web','--clear','--output-dir',out],{cwd:mobile,stdio:'inherit',env:{...process.env,CI:'1',EXPO_PUBLIC_API_URL:api}});
  // Expo writes absolute paths from the site root; the app lives under /app.
  const move=text=>text.replaceAll('"/_expo/','"'+base+'/_expo/').replaceAll('"/assets/','"'+base+'/assets/');
  const html=move(readFileSync(join(out,'index.html'),'utf8'))
    .replace('<html lang="en">','<html lang="ru">')
    .replace('</head>','  <link rel="icon" href="/favicon.svg" />\n    <link rel="manifest" href="/manifest.webmanifest" />\n    <meta name="theme-color" content="#f9f9f8" />\n  </head>');
  // run.html is the app itself; index.html is the frame that shows it on a wide screen (scripts/web-app/index.html).
  writeFileSync(join(out,'run.html'),html);rmSync(join(out,'index.html'));
  const scripts=join(out,'_expo','static','js','web');
  for(const file of readdirSync(scripts))if(file.endsWith('.js'))writeFileSync(join(scripts,file),move(readFileSync(join(scripts,file),'utf8')));
  rmSync(target,{recursive:true,force:true});
  cpSync(out,target,{recursive:true});
  cpSync(join(root,'scripts','web-app','index.html'),join(target,'index.html'));
  cpSync(join(root,'scripts','web-app','frame.css'),join(target,'frame.css'));
  // The desktop frame: the app's own wordmark and heading font.
  cpSync(join(mobile,'assets','brand','wordmark@2x.png'),join(target,'frame','wordmark.png'));
  cpSync(join(mobile,'assets','fonts','Unbounded-SemiBold.ttf'),join(target,'frame','Unbounded-SemiBold.ttf'));
  console.log('Web app: '+target+' (API '+api+')');
}finally{rmSync(out,{recursive:true,force:true});}
