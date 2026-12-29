'use client';
import { useState, useEffect } from 'react';
import ui from './operations.module.css';
async function command(op: string) {
  const csrf = document.cookie
    .split('; ')
    .find((v) => v.startsWith('__Host-gym-csrf='))
    ?.split('=')[1];
  return fetch('/api/v1/gym/private', {
    method: 'POST',
    cache: 'no-store',
    redirect: 'error',
    headers: {
      'content-type': 'application/json',
      'x-exgym-request': '1',
      'x-csrf-token': csrf ?? ''
    },
    body: JSON.stringify({ op })
  });
}
export function PrivatePlan() {
  const [plan, show] = useState<{
    version: number;
    cycle: string;
    members: number;
    staff: number;
  }>();
  useEffect(() => {
    void command('offer')
      .then(async (r) => {
        if (!r.ok) throw Error();
        show(await r.json());
      })
      .catch(() => say('Plan unavailable. Check your session and approval.'));
  }, []);
  const [busy, wait] = useState(false),
    [message, say] = useState('');
  async function select() {
    wait(true);
    try {
      const response = await command('select');
      if (response.ok) {
        location.reload();
        return;
      }
      say(
        response.status === 429
          ? 'Too many attempts. Please wait.'
          : 'Selection unavailable. Check your approval and session.'
      );
    } catch {
      say('Connection interrupted. Retry selection.');
    } finally {
      wait(false);
    }
  }
  return (
    <section className={ui.plan}>
      <h2 className="font-bold">Private plan</h2>
      <p>Synthetic only. Pilot access requires separate approval. No payment.</p>
      {plan ? (
        <p>
          {plan.cycle} · v{plan.version} · {plan.members} members · {plan.staff} Staff
        </p>
      ) : (
        !message && <p>Loading plan…</p>
      )}
      <button className={ui.btn} disabled={busy || !plan} onClick={select}>
        {busy ? 'Selecting…' : 'Select approved plan'}
      </button>
      <p role="status">{message}</p>
    </section>
  );
}
