import {redirect} from 'next/navigation';
import SignInScreen from '../../components/sign-in-screen';
// The site is the phone app built for the browser (/app, scripts/build-web-app.mjs). The app signs in with a token of its own,
// so the pages that still read the browser session (the admin console) keep this cookie sign-in; everyone else goes to the app.
export const dynamic='force-dynamic';
export default async function SignIn({searchParams}:{searchParams:Promise<{next?:string}>}){
 const {next}=await searchParams;
 if(typeof next!=='string'||!/^\/admin(?:[/?#]|$)/.test(next))redirect('/app/');
 return <SignInScreen next={next}/>;
}
