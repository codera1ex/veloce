'use client';

import { useState, type FormEvent } from 'react';

export const FITMANTRA_WHATSAPP_E164 = '';
export const FITMANTRA_WHATSAPP_DISPLAY = '';
export const FITMANTRA_SUPPORT_EMAIL = 'kshitijshresth2008@gmail.com';
export const FITMANTRA_DEMO_HOURS = 'Mon–Sat, 10:00 AM – 7:00 PM IST';

interface InquiryDraft {
  fullName: string;
  gymName: string;
  city: string;
  whatsapp: string;
  message: string;
}

export function ContactForm() {
  const [fullName, setFullName] = useState('');
  const [gymName, setGymName] = useState('');
  const [city, setCity] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState<InquiryDraft | null>(null);

  const focus =
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-800';
  const inputClass = `mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-950 placeholder:text-slate-400 focus:border-teal-800 focus:outline-none ${focus}`;

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const draft: InquiryDraft = {
      fullName: fullName.trim(),
      gymName: gymName.trim(),
      city: city.trim(),
      whatsapp: whatsapp.trim(),
      message: message.trim()
    };
    if (!draft.fullName || !draft.gymName || !draft.city || !draft.whatsapp || !draft.message) {
      setError('Please complete all required fields.');
      return;
    }
    const normalizedWhatsapp = draft.whatsapp.replace(/[\s-]/g, '');
    if (!/^\+?[1-9]\d{9,14}$/.test(normalizedWhatsapp)) {
      setError('Enter a valid WhatsApp number (10–15 digits, e.g. +91 98765 43210).');
      return;
    }
    setError('');
    setSubmitted(draft);
  }

  if (submitted) {
    const summaryText = [
      `Hi FitMantra team,`,
      `Name: ${submitted.fullName}`,
      `Gym: ${submitted.gymName} (${submitted.city})`,
      `WhatsApp: ${submitted.whatsapp}`,
      `Message: ${submitted.message}`
    ].join('\n');

    const mailtoHref = `mailto:${FITMANTRA_SUPPORT_EMAIL}?subject=${encodeURIComponent(
      `FitMantra Demo Inquiry — ${submitted.gymName}`
    )}&body=${encodeURIComponent(summaryText)}`;

    const whatsappHref = FITMANTRA_WHATSAPP_E164
      ? `https://wa.me/${FITMANTRA_WHATSAPP_E164}?text=${encodeURIComponent(summaryText)}`
      : null;

    return (
      <div
        role="status"
        className="rounded-2xl border border-teal-800/30 bg-teal-50 p-6 text-slate-900"
      >
        <p className="text-sm font-semibold uppercase tracking-wider text-teal-800">
          Inquiry Ready
        </p>
        <h3 className="mt-2 text-xl font-bold text-slate-950">
          Thanks, {submitted.fullName} — choose how to send
        </h3>
        <p className="mt-2 text-sm leading-6 text-slate-700">
          Your demo request for <strong>{submitted.gymName}</strong> ({submitted.city}) is prepared.
          Send it directly below:
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <a
            href={mailtoHref}
            className={`inline-flex min-h-11 items-center rounded-lg bg-teal-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-900 ${focus}`}
          >
            Send via Email
          </a>
          {whatsappHref && (
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex min-h-11 items-center rounded-lg border border-slate-400 bg-white px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-slate-50 ${focus}`}
            >
              Send via WhatsApp
            </a>
          )}
          <button
            type="button"
            onClick={() => {
              setSubmitted(null);
              setFullName('');
              setGymName('');
              setCity('');
              setWhatsapp('');
              setMessage('');
            }}
            className={`inline-flex min-h-11 items-center rounded-lg px-4 py-2.5 text-sm font-medium text-slate-700 hover:text-slate-950 ${focus}`}
          >
            Submit another inquiry
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium text-slate-800">
          Full Name
          <input
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Aarav Sharma"
            className={inputClass}
          />
        </label>
        <label className="block text-sm font-medium text-slate-800">
          Gym Name
          <input
            required
            value={gymName}
            onChange={(e) => setGymName(e.target.value)}
            placeholder="Ironworks Fitness"
            className={inputClass}
          />
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium text-slate-800">
          City
          <input
            required
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Bengaluru"
            className={inputClass}
          />
        </label>
        <label className="block text-sm font-medium text-slate-800">
          WhatsApp Number
          <input
            required
            type="tel"
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value)}
            placeholder="+91 98765 43210"
            className={inputClass}
          />
        </label>
      </div>

      <label className="block text-sm font-medium text-slate-800">
        <span className="flex items-center justify-between">
          <span>Message / Query</span>
          <span className="text-xs font-normal text-slate-500">{message.length}/1000</span>
        </span>
        <textarea
          required
          rows={4}
          maxLength={1000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Tell us about your gym, active member count, or when you'd like a live FitMantra demo."
          className={inputClass}
        />
      </label>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
        >
          {error}
        </p>
      )}

      <button
        type="submit"
        className={`inline-flex min-h-11 items-center rounded-lg bg-teal-800 px-6 py-3 text-sm font-semibold text-white hover:bg-teal-900 ${focus}`}
      >
        Send Connect Inquiry
      </button>
    </form>
  );
}
