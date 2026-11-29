import {redirect} from 'next/navigation';
// The site is the phone app built for the browser (/app, scripts/build-web-app.mjs); old addresses lead there.
export const dynamic='force-dynamic';
export default function Workspace(){redirect('/app/');}
