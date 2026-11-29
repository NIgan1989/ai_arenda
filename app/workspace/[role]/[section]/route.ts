import {env} from 'cloudflare:workers';
// Old addresses of the site's screens still come in links from Telegram and push (lib/web-push.ts, lib/delivery.ts),
// such as /workspace/owner/bookings?entity=…. The site is now the phone app built for the browser (/app): it is served
// right at the same address, so the app reads the link itself (mobile/src/deep-links.ts) and opens that booking or cleaning.
// Without the built app (a local start without it) the address leads to /app/.
export async function GET(request:Request){
 try{
  const app=await env.ASSETS.fetch(new URL('/app/run',request.url));
  if(app.ok&&(app.headers.get('content-type')||'').includes('text/html'))return new Response(app.body,{status:200,headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store'}});
 }catch{/* No assets binding here: fall back to the redirect. */}
 return Response.redirect(new URL('/app/',request.url),307);
}
