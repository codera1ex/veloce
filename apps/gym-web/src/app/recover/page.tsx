'use client';
import ui from '../login/portal-login.module.css';
import {useEffect,useRef,useState,type FormEvent} from 'react';
const req={method:'POST',credentials:'same-origin',redirect:'error',cache:'no-store',headers:{'content-type':'application/json','x-exgym-request':'1'}} as const;
const inputClass='mt-2 w-full rounded border p-2 focus-visible:outline-2 focus-visible:outline-offset-2';
async function send(path:string,payload:Record<string,string>){
 const r=await fetch(path,{...req,body:JSON.stringify(payload)});
 if(r.status===429)throw Error('RATE_LIMITED');
 if(!r.ok)throw Error('Unable to verify the request. Try again or contact authorized support.');
 return r.status===204?{}:await r.json() as Record<string,unknown>;
}

type Stage='owner'|'staff-request'|'staff-code'|'staff-password'|'done';
export default function WorkforceRecovery(){
 const [stage,setStage]=useState<Stage>('owner'),[secure,setSecure]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false),[receipt,setReceipt]=useState(''),[challenge,setChallenge]=useState(''),[purpose,setPurpose]=useState<'STAFF_SETUP_CODE'|'STAFF_RESET_CODE'>('STAFF_RESET_CODE'),[showPassword,setShowPassword]=useState(false);
 const generation=useRef(0);
 useEffect(()=>{setSecure(location.protocol==='https:');const reset=()=>{document.querySelectorAll<HTMLFormElement>('main form').forEach(form=>form.reset());generation.current++;setReceipt('');setChallenge('');setShowPassword(false);setStage('owner');setError('');setBusy(false);};const visibility=()=>{if(document.visibilityState==='hidden')reset()};addEventListener('pagehide',reset);document.addEventListener('visibilitychange',visibility);return()=>{removeEventListener('pagehide',reset);document.removeEventListener('visibilitychange',visibility)}},[]);
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(!secure||busy)return;setBusy(true);setError('');
  const id=++generation.current,form=e.currentTarget,data=new FormData(form),v=(k:string)=>String(data.get(k)??''); 
  try{
   let result:Record<string,unknown>;
   if(stage==='owner'){result=await send('/api/v1/auth/recovery/request',{email:v('email')});if(id===generation.current)setStage('done');}
   else if(stage==='staff-request'){result=await send('/api/v1/auth/recovery/request',{gymSelector:v('gymSelector'),username:v('username')});if(id===generation.current&&typeof result.requestRef==='string'){setReceipt(result.requestRef);setStage('staff-code')}}
   else if(stage==='staff-code'){result=await send('/api/v1/auth/recovery/complete',{purpose,requestRef:v('requestRef'),code:v('code')});if(id===generation.current&&typeof result.challenge==='string'){setChallenge(result.challenge);setReceipt('');setStage('staff-password')}}
   else if(stage==='staff-password'){await send('/api/v1/auth/recovery/complete',{purpose:purpose==='STAFF_SETUP_CODE'?'STAFF_SETUP_CHALLENGE':'STAFF_RESET_CHALLENGE',challenge,newPassword:v('newPassword')});if(id===generation.current){setChallenge('');setStage('done')}}
  }catch(error){if(id===generation.current)setError(error instanceof Error&&error.message==='RATE_LIMITED'?'Too many attempts. Please wait before retrying.':'Unable to verify the request. Try again or contact your authorized gym owner.')}finally{form.reset();if(id===generation.current)setBusy(false)}
 }
 const choose=(s:Stage)=>{generation.current++;setChallenge('');setReceipt('');setShowPassword(false);setError('');setStage(s)};
 return <main className={ui.secondary}><div className={ui.secondaryPanel}><div className={ui.brandEyebrow}><span className={ui.brandMark} aria-hidden="true"><i/><i/><i/></span><span>EXGYM <b>/</b> GYM WORKFORCE</span></div><h1 className="text-3xl font-bold">Gym account setup and recovery</h1>
  <details className={ui.motionControls}><summary>Motion preferences</summary><label><input type="checkbox" autoComplete="off"/> Reduce decorative motion</label></details>
  <p className={ui.reducedNote}>Motion reduced by your device preference.</p><p className="mt-4">Recovery requires verified identity. Staff should contact their authorized Gym Owner for private code delivery.</p>
 {!secure&&<p role="status" className={ui.edgeAlert}>Secure HTTPS required.</p>}
 <div className={ui.modeTabs} role="group" aria-label="Recovery mode">
  <button disabled={busy} type="button" aria-pressed={stage==='owner'} onClick={()=>choose('owner')} className={ui.modeTab}>Owner email recovery</button>
  <button disabled={busy} type="button" aria-pressed={stage==='staff-request'} onClick={()=>choose('staff-request')} className={ui.modeTab}>Staff request</button>
  <button disabled={busy} type="button" aria-pressed={stage==='staff-code'||stage==='staff-password'} onClick={()=>choose('staff-code')} className={ui.modeTab}>I have a staff code</button>
 </div>
 {stage==='done'?<p role="status" className={ui.edgeStatus}>Request submitted. Follow verified instructions, or return to sign-in after completing account setup or recovery.</p>:<form onSubmit={submit} className="mt-6"><fieldset disabled={!secure||busy} className="space-y-4">
 <div key={stage} className={ui.roleFields}>
 {stage==='owner'&&<label className="block">Email<input className={inputClass} name="email" type="email" autoComplete="email" required/></label>}
 {stage==='staff-request'&&<><label className="block">Gym code or domain<input className={inputClass} name="gymSelector" required/></label><label className="block">Username<input className={inputClass} name="username" autoComplete="username" required/></label></>}
 {stage==='staff-code'&&<><label className="block">Purpose<select className={inputClass} value={purpose} onChange={e=>setPurpose(e.target.value==='STAFF_SETUP_CODE'?'STAFF_SETUP_CODE':'STAFF_RESET_CODE')}><option value="STAFF_RESET_CODE">Reset password</option><option value="STAFF_SETUP_CODE">First account setup</option></select></label><label className="block">Request reference<input className={inputClass} name="requestRef" defaultValue={receipt} required/></label><label className="block">Code from Gym Owner<input className={inputClass} name="code" type="password" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{8}" maxLength={8}/></label></>}
 {stage==='staff-password'&&<label className="block">New password<span className={ui.passwordWrap}><input className={inputClass} name="newPassword" type={showPassword?'text':'password'} autoComplete="new-password" minLength={15} required/><button type="button" className={ui.pwToggle} aria-label={showPassword?'Hide password':'Show password'} aria-pressed={showPassword} onClick={()=>setShowPassword(v=>!v)}>{showPassword?'Hide':'Show'}</button></span></label>}
 </div>
 <button className="rounded bg-blue-800 px-4 py-3 font-semibold text-white disabled:opacity-60" aria-busy={busy} type="submit">{busy?'Verifying…':'Continue'}</button></fieldset></form>}
 {error&&<p role="alert" className={ui.edgeAlert}>{error}</p>}
 <nav aria-label="Account links" className={ui.linkRow}>
  <a href="/login" className={ui.navLinkMuted}>Return to sign-in</a>
 </nav></div></main>;
}
