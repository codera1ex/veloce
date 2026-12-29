import type { RuntimeAudience } from '@gym-erp/contracts';
import { PRIVATE_NO_STORE_CACHE_CONTROL } from '@gym-erp/config';

export const dynamic = 'force-dynamic';

const AUDIENCE: RuntimeAudience = 'platform_admin';

export default function AdminHomePage() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-16">
      <header className="border-b border-slate-800 pb-6">
        <p className="text-sm font-semibold uppercase tracking-wide text-slate-400">
          {AUDIENCE} · Development preview
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-white">
          Platform Admin Shell
        </h1>
      </header>
      <main className="mt-8 space-y-4">
        <p className="text-base leading-7 text-slate-300">
          Separate Super Admin sign-in, MFA and recovery flows are implemented for the isolated
          development environment. Live access requires approved configuration; platform operations remain deferred.
        </p>
        <a href="/login" className="inline-block underline font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 text-cyan-300">Sign in</a>
        <a href="/platform-preview" className="block underline font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 text-cyan-300">View platform operations preview</a>
        <p className="text-xs text-slate-400" data-testid="cache-policy">
          Private response policy: {PRIVATE_NO_STORE_CACHE_CONTROL}
        </p>
      </main>
    </div>
  );
}
