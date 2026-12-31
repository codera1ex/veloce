'use client';
import ui from '../login/portal-login.module.css';
import {setCodePointLimit} from '../text-length';
import {useEffect,useRef,useState,type FormEvent} from 'react';

export default function OwnerResetPage(){
 const proof=useRef<string|null>(null),loaded=useRef(false),inFlight=useRef(false);
 const [ready,setReady]=useState(false),[secure,setSecure]=useState(false),[busy,setBusy]=useState(false),[done,setDone]=useState(false),[requested,setRequested]=useState(false),[message,setMessage]=useState('');
 const [showPassword,setShowPassword]=useState(false);
 useEffect(()=>{
  if(loaded.current)return;loaded.current=true;
  setSecure(window.location.protocol==='https:');
  const p=new URLSearchParams(window.location.hash.slice(1));
  const value=p.get('proof');
  // Strip the sensitive fragment immediately; never place it in local/session storage or UI.
  window.history.replaceState(null,'',window.location.pathname);
  if(window.location.protocol==='https:'&&p.size===1&&value&&/^[A-Za-z0-9_-]{43}$/.test(value)){
   proof.current=value;setReady(true);
  }else if(value)setMessage('This reset link could not be verified. Request a new link.');
 },[]);
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(!proof.current||!ready||inFlight.current)return;
  const form=e.currentTarget;
  const passwordInput=form.querySelector<HTMLInputElement>('input[name=password]');
  if(passwordInput)setCodePointLimit(passwordInput,128,15);
  if(!form.reportValidity())return;
  inFlight.current=true;setBusy(true);setMessage('');
  const fields=new FormData(form),password=String(fields.get('password')??'');
  form.reset();
  try{
   const res=await fetch('/api/v1/auth/recovery/complete',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
    headers:{'content-type':'application/json','x-exgym-request':'1'},body:JSON.stringify({purpose:'OWNER_RESET_LINK',proof:proof.current,newPassword:password})});
   if(res.ok){proof.current=null;setReady(false);setDone(true);}
   else setMessage(res.status===429?'Please wait before retrying.':'Reset could not be completed. Check the password or request a new link.');
  }catch{setMessage('Reset is temporarily unavailable. Try again.');}
  finally{inFlight.current=false;setBusy(false);}
 }
 async function requestLink(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(!secure||inFlight.current)return;
  inFlight.current=true;setBusy(true);setMessage('');
  const form=e.currentTarget,email=String(new FormData(form).get('email')??'');form.reset();
  try{
   const res=await fetch('/api/v1/auth/recovery/request',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
    headers:{'content-type':'application/json','x-exgym-request':'1'},body:JSON.stringify({email})});
   if(res.status===202)setRequested(true);
   else setMessage(res.status===429?'Please wait before retrying.':'Request is temporarily unavailable. Try again.');
  }catch{setMessage('Request is temporarily unavailable. Try again.');}
  finally{inFlight.current=false;setBusy(false);}
 }
 return <main className={ui.secondary}><div className={ui.secondaryPanel}><div className={ui.brandEyebrow}><span className={ui.brandMark} aria-hidden="true"><i/><i/><i/></span><span>EXGYM <b>/</b> GYM WORKFORCE</span></div>
  <h1 className="text-3xl font-bold">Reset your Gym Owner password</h1>
  <details className={ui.motionControls}><summary>Motion preferences</summary><label><input type="checkbox" autoComplete="off"/> Reduce decorative motion</label></details>
  <p className={ui.reducedNote}>Motion reduced by your device preference.</p>
  <p className="mt-4 text-slate-700">Use the private link from your registered mailbox. Choose a unique password of 15–128 characters.</p>
  {done?<p role="status" className={ui.edgeStatus}>Password reset. Sign in again using your new password.</p>:requested?<p role="status" className={ui.edgeStatus}>If the account is eligible, a reset link will be sent privately to the registered mailbox.</p>:!ready?<form onSubmit={requestLink} className="mt-6 space-y-4"><label className="block">Registered email<input required name="email" type="email" autoComplete="email" disabled={!secure||busy} className="mt-2 block w-full rounded border border-slate-500 px-3 py-2"/></label><button type="submit" aria-busy={busy} disabled={!secure||busy} className="rounded bg-blue-800 px-4 py-3 font-semibold text-white disabled:opacity-60">{busy?'Sending…':'Request reset link'}</button></form>:
   <form onSubmit={submit} className="mt-6 space-y-4">
    <label className="block">New password<span className={ui.passwordWrap}><input required name="password" type={showPassword?'text':'password'} autoComplete="new-password" maxLength={256} onInput={(e)=>setCodePointLimit(e.currentTarget,128,15)}
     disabled={!ready||busy} className="mt-2 block w-full rounded border border-slate-500 px-3 py-2"/><button type="button" className={ui.pwToggle} aria-label={showPassword?'Hide password':'Show password'} aria-pressed={showPassword} onClick={()=>setShowPassword(v=>!v)}>{showPassword?'Hide':'Show'}</button></span></label>
    <button type="submit" aria-busy={busy} disabled={!ready||busy} className="rounded bg-blue-800 px-4 py-3 font-semibold text-white disabled:opacity-60">{busy?'Verifying…':'Reset password'}</button>
   </form>}
  {!done&&(ready||requested)&&<button type="button" disabled={busy} className={`mt-4 ${ui.inlineAction}`} onClick={()=>{if(inFlight.current)return;proof.current=null;setReady(false);setRequested(false);setShowPassword(false);setMessage('');}}>Request a new reset link</button>}
  {message&&<p role="alert" className={ui.edgeAlert}>{message}</p>}
  <nav aria-label="Account links" className={ui.linkRow}>
    <a className={ui.navLinkMuted} href="/login">Return to sign-in</a>
  </nav>
 </div></main>;
}
