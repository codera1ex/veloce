'use client';
import { useEffect, useState, useRef } from 'react';
import { formatInr, getCsrfToken } from '../dashboard/api';

type Offer = {
  version: string;
  tier: string;
  cycle: string;
  pricePaise: string;
  members: number;
  staff: number;
};
const path = '/api/v1/onboarding/plans';
export function ApprovedOffer() {
  const [offer, setOffer] = useState<Offer>();
  const [message, setMessage] = useState('Checking your approved pilot offer…');
  const [busy, setBusy] = useState(false);
  const request = useRef('');
  useEffect(() => {
    const controller = new AbortController();
    void fetch('/api/v1/onboarding/offer', {
      signal: controller.signal,
      cache: 'no-store',
      redirect: 'error'
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const value = await r.json();
        if (!value?.version) throw Error();
        setOffer(value);
        setMessage('');
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setMessage(
            'No approved pilot offer available. Contact support or reload to check again.'
          );
      });
    return () => controller.abort();
  }, []);
  async function select() {
    if (!offer || busy) return;
    setBusy(true);
    try {
      request.current ||= crypto.randomUUID();
      const r = await fetch(path, {
        method: 'POST',
        redirect: 'error',
        headers: {
          'content-type': 'application/json',
          'x-exgym-request': '1',
          'x-csrf-token': getCsrfToken()
        },
        body: JSON.stringify({ planVersionId: offer.version, requestRef: request.current })
      });
      if (r.status !== 201) throw Error();
      location.reload();
    } catch {
      setMessage('Could not confirm selection. Retry or reload to check your subscription.');
      setBusy(false);
    }
  }
  return (
    <section>
      {offer && (
        <>
          <p>
            {offer.tier} · {offer.cycle} · {formatInr(offer.pricePaise)}
          </p>
          <p>
            {offer.members} members · {offer.staff} staff
          </p>
          <button
            type="button"
            className="my-3 rounded-xl bg-emerald-500 px-4 py-2 text-slate-950"
            disabled={busy}
            onClick={() => void select()}
          >
            Select plan for manual activation
          </button>
        </>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
