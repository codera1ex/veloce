import type { RuntimeAudience } from '@gym-erp/contracts';
import { PRIVATE_NO_STORE_CACHE_CONTROL } from '@gym-erp/config';

export const dynamic = 'force-dynamic';

const AUDIENCE: RuntimeAudience = 'gym_workforce';
const previewGroups=[
 {title:'Getting started',description:'Public onboarding example',routes:[{href:'/signup',label:'View signup preview'}]},
 {title:'Gym work',description:'Membership and gym finance examples',routes:[{href:'/operations-preview',label:'View gym operations preview'},{href:'/finance-preview',label:'View gym finance preview'}]},
 {title:'Subscription & communications',description:'SaaS billing and notification examples',routes:[{href:'/saas-gateway-preview',label:'View SaaS gateway preview'},{href:'/notification-preview',label:'View notification preview'}]},
 {title:'Member experience',description:'Mobile-sized browser prototype, not an Android app',routes:[{href:'/member-preview',label:'View Member app preview'}]}
] as const;

export default function GymHomePage() {
  return (
    <div className="mx-auto max-w-4xl px-5 py-10 sm:px-8 sm:py-16">
      <header className="border-b border-slate-200 pb-6">
        <p className="text-sm font-semibold uppercase tracking-wide text-slate-600">
          {AUDIENCE} · Development preview
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
          Gym Workforce Shell
        </h1>
      </header>
      <main className="mt-8 space-y-5">
        <p className="text-base leading-7 text-slate-700">
          Gym Owner and Staff identity flows are implemented for the isolated development environment.
          Live registration, dashboards and gym operations are not available for customers.
        </p>
        <a href="/login" className="inline-flex min-h-11 items-center rounded-lg border border-teal-800 px-4 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 text-teal-900">Sign in</a>
        <nav aria-label="Fictional product walkthroughs" className="grid gap-3 sm:grid-cols-2">
          {previewGroups.map(group=><section key={group.title} className="min-w-0 rounded-xl border border-slate-300 bg-white p-4 shadow-sm">
            <h2 className="font-bold text-slate-950">{group.title}</h2>
            <p className="mt-1 text-sm leading-5 text-slate-600">{group.description}</p>
            <ul className="mt-3 space-y-1">{group.routes.map(route=><li key={route.href}><a href={route.href} className="flex min-h-11 items-center rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-teal-900 underline focus-visible:outline-2 focus-visible:outline-offset-2">{route.label}</a></li>)}</ul>
          </section>)}
        </nav>
        <p className="text-xs text-slate-500" data-testid="cache-policy">
          Private response policy: {PRIVATE_NO_STORE_CACHE_CONTROL}
        </p>
      </main>
    </div>
  );
}
