'use client';
import {useCallback,useEffect,useRef,useState} from 'react';

const request={credentials:'same-origin',redirect:'error',cache:'no-store'} as const;
let pendingAdminRefresh:Promise<boolean>|null=null;

export async function refreshAdminSession():Promise<boolean>{
 if(pendingAdminRefresh)return pendingAdminRefresh;
 pendingAdminRefresh=(async()=>{
  const csrf=document.cookie.split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-admin-csrf='))?.slice('__Host-admin-csrf='.length);
  if(!csrf)return false;
  try{
   const r=await fetch('/api/v1/auth/platform/refresh',{...request,method:'POST',headers:{'content-type':'application/json','x-exgym-request':'1','x-csrf-token':csrf},body:'{}'});
   return r.ok;
  }catch{
   return false;
  }
 })().finally(()=>{pendingAdminRefresh=null;});
 return pendingAdminRefresh;
}

export function useAuthSession(){
 const [signedIn,setSignedIn]=useState(false), [checking,setChecking]=useState(true);
 const [unavailable,setUnavailable]=useState(false);
 const [website,setWebsite]=useState(false);
 const generation=useRef(0), active=useRef<AbortController|null>(null);
 const clear=useCallback(()=>{generation.current++;active.current?.abort();active.current=null;setSignedIn(false);setChecking(false)},[]);
 const revalidate=useCallback(async()=>{
  const serial=++generation.current;active.current?.abort();
  const controller=new AbortController();active.current=controller;
  setSignedIn(false);setUnavailable(false);
  if(location.protocol!=='https:'||document.visibilityState!=='visible'){setChecking(false);return;}
  setChecking(true);
  try {
   let r=await fetch('/api/v1/auth/platform/session',{...request,signal:controller.signal});
   if(r.status===401&&await refreshAdminSession()&&!controller.signal.aborted){
    r=await fetch('/api/v1/auth/platform/session',{...request,signal:controller.signal});
   }
   if(!r.ok){
    if(serial===generation.current&&r.status!==401&&r.status!==403)setUnavailable(true);
    return;
   }
   const x:unknown=await r.json();
   if(serial===generation.current&&document.visibilityState==='visible'&&typeof x==='object'&&x!==null&&'authenticated' in x&&x.authenticated===true&&'role' in x&&x.role==='SUPER_ADMIN'){setWebsite('privateWebsite'in x&&x.privateWebsite===true);setSignedIn(true);}
     else if(serial===generation.current)setUnavailable(true);
  }catch{if(serial===generation.current)setUnavailable(true);}finally{if(serial===generation.current)setChecking(false);}
 },[]);
 useEffect(()=>{
 const focus=()=>{void revalidate()}, visibility=()=>document.visibilityState==='visible'?focus():clear();
 focus();window.addEventListener('focus',focus);window.addEventListener('pageshow',focus);window.addEventListener('pagehide',clear);document.addEventListener('visibilitychange',visibility);
 return()=>{window.removeEventListener('focus',focus);window.removeEventListener('pageshow',focus);window.removeEventListener('pagehide',clear);document.removeEventListener('visibilitychange',visibility);generation.current++;active.current?.abort()};
 },[clear,revalidate]);
 async function logout(){
  clear();
  const value=document.cookie.split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-admin-csrf='))?.slice('__Host-admin-csrf='.length);
  if(!value){await revalidate();return false;}
  try{
   const r=await fetch('/api/v1/auth/platform/logout',{...request,method:'POST',headers:{'content-type':'application/json','x-exgym-request':'1','x-csrf-token':value},body:'{}'});
   await revalidate();return r.ok;
  }catch{await revalidate();return false;}
 }
 return {unavailable,website,signedIn,checking,revalidate,logout};
}
