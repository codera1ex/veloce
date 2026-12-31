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

type Stage='begin'|'enroll'|'reset'|'codes'|'done';
type Action='BOOTSTRAP'|'REENROLLMENT'|'RECOVERY_CODE'|'EMERGENCY_RECOVERY';
export default function PlatformRecovery(){
 const [stage,setStage]=useState<Stage>('begin'),[action,setAction]=useState<Action>('BOOTSTRAP'),[secure,setSecure]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[challenge,setChallenge]=useState(''),[seed,setSeed]=useState(''),[codes,setCodes]=useState<string[]>([]),[showPassword,setShowPassword]=useState(false);
 const generation=useRef(0);
 useEffect(()=>{setSecure(location.protocol==='https:');const reset=()=>{document.querySelectorAll<HTMLFormElement>('main form').forEach(form=>form.reset());generation.current++;setChallenge('');setSeed('');setCodes([]);setShowPassword(false);setStage('begin');setError('');setBusy(false)};const visibility=()=>{if(document.visibilityState==='hidden')reset()};addEventListener('pagehide',reset);document.addEventListener('visibilitychange',visibility);return()=>{removeEventListener('pagehide',reset);document.removeEventListener('visibilitychange',visibility)}},[]);
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(!secure||busy)return;setBusy(true);setError('');
  const id=++generation.current,form=e.currentTarget,data=new FormData(form),v=(k:string)=>String(data.get(k)??'');
  try{
   if(stage==='begin'){
    const enrolling=action==='BOOTSTRAP'||action==='REENROLLMENT';
    const x=await send(enrolling?'/api/v1/auth/platform/mfa/enroll':'/api/v1/auth/platform/recover',{proof:v('proof'),action,...(action==='RECOVERY_CODE'?{code:v('code')}:{})});
    if(id!==generation.current||typeof x.challenge!=='string')return;
    setChallenge(x.challenge);
    if(enrolling){if(typeof x.seedBase32!=='string')throw Error('Invalid response');setSeed(x.seedBase32);setStage('enroll')}else setStage('reset');
   }else if(stage==='enroll'){
    const x=await send('/api/v1/auth/platform/mfa/verify',{challenge,factor:v('factor'),purpose:'enrollment'});
    if(id!==generation.current)return;
    setSeed('');setChallenge('');
    if(!Array.isArray(x.recoveryCodes)||!x.recoveryCodes.every(c=>typeof c==='string'))throw Error('Invalid response');
    setCodes(x.recoveryCodes);setStage('codes');
   }else if(stage==='reset'){
    await send('/api/v1/auth/platform/recovery/complete',{challenge,newPassword:v('newPassword')});
    if(id===generation.current){setChallenge('');setStage('done')}
   }
  }catch(error){if(id===generation.current)setError(error instanceof Error&&error.message==='RATE_LIMITED'?'Too many attempts. Please wait before retrying.':'Unable to verify the request. Contact the independent custody authority if assistance is needed.')}finally{form.reset();if(id===generation.current)setBusy(false)}
 }
 return <main className={ui.secondary}><div className={ui.secondaryPanel}><div className={ui.brandEyebrow}><span className={ui.brandMark} aria-hidden="true"><i/><i/><i/></span><span>EXGYM <b>/</b> PLATFORM ADMINISTRATION</span></div><h1 className="text-3xl font-bold">Super Admin enrollment and recovery</h1>
  <details className={ui.motionControls}><summary>Motion preferences</summary><label><input type="checkbox" autoComplete="off"/> Reduce decorative motion</label></details>
  <p className={ui.reducedNote}>Motion reduced by your device preference.</p><p className="mt-4 text-slate-300">Independent custody approval is required. Recovery never signs you in automatically.</p>{!secure&&<p role="status" className={ui.edgeAlert}>Secure HTTPS required.</p>}
 {stage==='codes'?<section aria-label="Recovery codes" className="mt-6"><h2 className="font-semibold">Store these recovery codes privately. Shown once.</h2><ul className="mt-3 font-mono break-all">{codes.map(c=><li key={c}>{c}</li>)}</ul><button type="button" onClick={()=>{setCodes([]);setStage('done')}} className="mt-5 rounded bg-cyan-300 p-3 text-slate-950">I have stored my codes</button></section>:
 stage==='done'?<p role="status" className={ui.edgeStatus}>Proof completed. Complete independent re-enrollment when required, then return to sign-in.</p>:
 <form onSubmit={submit} className="mt-6"><fieldset className="space-y-4" disabled={!secure||busy}>
 <div key={stage} className={ui.stepFields}>
 {stage==='begin'&&<><label className="block">Action<select className={inputClass+' bg-slate-900'} value={action} onChange={e=>setAction(e.target.value as Action)}><option value="BOOTSTRAP">Initial enrollment</option><option value="REENROLLMENT">Re-enrollment</option><option value="RECOVERY_CODE">Recovery with a code</option><option value="EMERGENCY_RECOVERY">Emergency recovery</option></select></label><label className="block">Independent proof<input className={inputClass+' bg-slate-900'} name="proof" type="password" autoComplete="off" required/></label>{action==='RECOVERY_CODE'&&<label className="block">Recovery code<input className={inputClass+' bg-slate-900'} name="code" type="password" autoComplete="off" required/></label>}</>}
 {stage==='enroll'&&<><p>Enter this setup key in your authenticator:</p><p className="break-all font-mono">{seed}</p><label className="block">Authenticator code<input className={inputClass+' bg-slate-900'} name="factor" type="password" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6}/></label></>}
 {stage==='reset'&&<label className="block">New password<span className={ui.passwordWrap}><input className={inputClass+' bg-slate-900'} name="newPassword" type={showPassword?'text':'password'} autoComplete="new-password" minLength={15} required/><button type="button" className={ui.pwToggle} aria-label={showPassword?'Hide password':'Show password'} aria-pressed={showPassword} onClick={()=>setShowPassword(v=>!v)}>{showPassword?'Hide':'Show'}</button></span></label>}
 </div>
 <button className="rounded bg-cyan-300 px-4 py-3 text-slate-950 font-semibold disabled:opacity-60" aria-busy={busy} type="submit">{busy?'Verifying…':'Continue'}</button></fieldset></form>}
 {error&&<p role="alert" className={ui.edgeAlert}>{error}</p>}
 <nav aria-label="Account links" className={ui.linkRow}>
  <a href="/login" className={ui.navLinkMuted}>Return to sign-in</a>
 </nav></div></main>;
}
