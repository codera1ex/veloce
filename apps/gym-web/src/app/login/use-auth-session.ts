'use client';
import {useCallback,useEffect,useRef,useState} from 'react';

const request={credentials:'same-origin',redirect:'error',cache:'no-store'} as const;
let pendingRefresh:Promise<boolean>|null=null;

export async function refreshSession():Promise<boolean>{
 if(pendingRefresh)return pendingRefresh;
 pendingRefresh=(async()=>{
  const csrf=document.cookie.split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-gym-csrf='))?.slice('__Host-gym-csrf='.length);
  if(!csrf)return false;
  try{
   const r=await fetch('/api/v1/auth/refresh',{...request,method:'POST',headers:{'content-type':'application/json','x-exgym-request':'1','x-csrf-token':csrf},body:'{}'});
   return r.ok;
  }catch{
   return false;
  }
 })().finally(()=>{pendingRefresh=null;});
 return pendingRefresh;
}

export function useAuthSession(){
 const [signedIn,setSignedIn]=useState(false), [checking,setChecking]=useState(true), [unavailable,setUnavailable]=useState(false);
 const [operations,setOperations]=useState(false);
 const [needsPlan,setNeedsPlan]=useState(false);
 const [website,setWebsite]=useState(false);
 const generation=useRef(0), active=useRef<AbortController|null>(null);
 const clear=useCallback(()=>{generation.current++;active.current?.abort();active.current=null;setSignedIn(false);setOperations(false);setChecking(false);setUnavailable(false)},[]);
 const revalidate=useCallback(async()=>{
  const serial=++generation.current;active.current?.abort();
  const controller=new AbortController();active.current=controller;
  setSignedIn(false);setOperations(false);setUnavailable(false);
  if(location.protocol!=='https:'||document.visibilityState!=='visible'){setChecking(false);return;}
  setChecking(true);
  try {
   let r=await fetch('/api/v1/auth/session',{...request,signal:controller.signal});
   if(r.status===401&&await refreshSession()&&!controller.signal.aborted){
    r=await fetch('/api/v1/auth/session',{...request,signal:controller.signal});
   }
   if(!r.ok){if(serial===generation.current&&document.visibilityState==='visible'&&r.status!==401&&r.status!==403)setUnavailable(true);return;}
   const x:unknown=await r.json();
   if(serial===generation.current&&document.visibilityState==='visible'&&typeof x==='object'&&x!==null&&'authenticated' in x&&x.authenticated===true&&'role' in x&&(x.role==='OWNER'||x.role==='STAFF')){setNeedsPlan(x.role==='OWNER' && 'billingStatus' in x && x.billingStatus==='NO_PLAN' && !('privateWebsite' in x));setWebsite('privateWebsite' in x&&x.privateWebsite===true&&x.role==='OWNER'&&'billingStatus' in x&&x.billingStatus==='NO_PLAN');setOperations('operations'in x&&x.operations===true);setSignedIn(true);}
  }catch{if(serial===generation.current&&document.visibilityState==='visible')setUnavailable(true);}finally{if(serial===generation.current)setChecking(false);}
 },[]);
 useEffect(()=>{
 const focus=()=>{void revalidate()}, visibility=()=>document.visibilityState==='visible'?focus():clear();
 focus();window.addEventListener('focus',focus);window.addEventListener('pageshow',focus);window.addEventListener('pagehide',clear);document.addEventListener('visibilitychange',visibility);
 return()=>{window.removeEventListener('focus',focus);window.removeEventListener('pageshow',focus);window.removeEventListener('pagehide',clear);document.removeEventListener('visibilitychange',visibility);generation.current++;active.current?.abort()};
 },[clear,revalidate]);
 async function logout(){
  clear();
  const value=document.cookie.split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-gym-csrf='))?.slice('__Host-gym-csrf='.length);
  if(!value){await revalidate();return false;}
  try{
   const r=await fetch('/api/v1/auth/logout',{...request,method:'POST',headers:{'content-type':'application/json','x-exgym-request':'1','x-csrf-token':value},body:'{}'});
   await revalidate();return r.ok;
  }catch{await revalidate();return false;}
 }
 return {needsPlan,website,operations,signedIn,checking,unavailable,revalidate,logout};
}
