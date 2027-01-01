import Link from 'next/link';

export default function NotFound() {
  const focus =
    'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-800';

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center px-5 py-16 text-center">
      <p className="text-sm font-semibold uppercase tracking-widest text-teal-800">FitMantra</p>
      <h1 className="mt-4 text-4xl font-bold tracking-tight text-slate-950 sm:text-5xl">
        Page not found
      </h1>
      <p className="mt-4 max-w-md text-base leading-7 text-slate-700">
        The page you&apos;re looking for doesn&apos;t exist or may have moved.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link
          href="/"
          className={`inline-flex min-h-11 items-center rounded-lg bg-teal-800 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-900 ${focus}`}
        >
          Back to Home
        </Link>
        <Link
          href="/contact"
          className={`inline-flex min-h-11 items-center rounded-lg border border-slate-400 bg-white px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-slate-50 ${focus}`}
        >
          Contact Support
        </Link>
      </div>
    </main>
  );
}
