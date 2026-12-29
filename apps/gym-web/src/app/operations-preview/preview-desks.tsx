'use client';
import {useState,type ReactNode} from 'react';
import {dashboardSample} from './dashboard-sample';

/** Switch between two published fictional examples, never authenticated roles. */
export function PreviewDesks({children}:{children:ReactNode}){
 const [desk,setDesk]=useState<'owner'|'staff'>('owner');
 return <>
  <nav aria-label="Fictional dashboard examples" className="mx-auto flex max-w-6xl gap-3 px-5 pt-5">
   {(['owner','staff'] as const).map(item=><button key={item} type="button"
     aria-pressed={desk===item} onClick={()=>setDesk(item)}
     className="min-h-11 rounded-lg border border-teal-700 px-4 font-semibold aria-pressed:bg-teal-900 aria-pressed:text-white">
     {item==='owner'?'Owner example':'Staff example'}</button>)}
  </nav>
  {desk==='owner'?children:<StaffDeskExample/>}
 </>;
}

export function StaffDeskExample(){
 return (<main className="mx-auto max-w-3xl px-5 py-9">
  <p className="text-sm font-semibold text-teal-800">Gym operations · Fictional Staff example</p>
  <h1 className="mt-2 text-3xl font-bold">Staff desk preview</h1>
  <p className="mt-3">Read-only sample with member-list and plan-list tasks. Selecting this example does not sign you in or change permissions.</p>
  <section aria-labelledby="staff-members" className="mt-6">
   <h2 id="staff-members" className="text-xl font-bold">Member directory</h2>
   <ul className="mt-2">{dashboardSample.staff.members.map(m=><li key={m.id}>{m.fullName}</li>)}</ul>
  </section>
  <section aria-labelledby="staff-plans" className="mt-6">
   <h2 id="staff-plans" className="text-xl font-bold">Active membership plans</h2>
   <ul className="mt-2">{dashboardSample.staff.activePlans.map(name=><li key={name}>{name}</li>)}</ul>
  </section>
 </main>);
}
