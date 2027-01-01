'use client';

import { PlatformDesk } from './platform-desk';
import ui from './portal-login.module.css';

import { useAuthSession } from './use-auth-session';
import { useEffect, useRef, useState, type FormEvent } from 'react';

const inputClass =
  'mt-2 w-full rounded-md border border-slate-500 bg-slate-900 px-3 py-2 text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300';
const buttonClass =
  'w-full rounded-md bg-cyan-300 px-4 py-3 font-semibold text-slate-950 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300';
const requestOptions = {
  method: 'POST',
  credentials: 'same-origin',
  redirect: 'error',
  cache: 'no-store',
  headers: { 'content-type': 'application/json', 'x-exgym-request': '1' }
} as const;

export default function AdminLoginPage() {
  const [secure, setSecure] = useState(false);
  const [challenge, setChallenge] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [motionPaused, setMotionPaused] = useState(false);
  const { unavailable, website, signedIn, checking, revalidate, logout } = useAuthSession();
  const [message, setMessage] = useState('');
  const [workspaceCleared, setWorkspaceCleared] = useState(false);
  const [nextPath, setNextPath] = useState<string | null>(null);
  const inFlight = useRef(false);
  const proofGeneration = useRef(0);
  const factorInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setSecure(window.location.protocol === 'https:');
    const rawNext = new URLSearchParams(window.location.search).get('next');
    if (rawNext && rawNext.startsWith('/') && !rawNext.startsWith('//') && !rawNext.startsWith('/\\')) {
      setNextPath(rawNext);
    }
    const reset = () => {
      document.querySelectorAll<HTMLFormElement>('main form').forEach((form) => form.reset());
      setShowPassword(false);
    };
    const visibility = () => {
      if (document.visibilityState === 'hidden') reset();
    };
    window.addEventListener('pagehide', reset);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('pagehide', reset);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);
  useEffect(() => {
    if (challenge) factorInput.current?.focus();
  }, [challenge]);
  useEffect(() => {
    const reset = () => {
      proofGeneration.current++;
      setChallenge(null);
    };
    const visibility = () => {
      if (document.visibilityState === 'hidden') reset();
    };
    window.addEventListener('pagehide', reset);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('pagehide', reset);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);

  // Only retain a generic notice, never draft values, identity or proof.
  useEffect(() => {
    if (!signedIn || !website) return;
    const note = () => setWorkspaceCleared(true);
    const visibility = () => {
      if (document.visibilityState === 'hidden') note();
    };
    window.addEventListener('focus', note);
    window.addEventListener('pagehide', note);
    window.addEventListener('pageshow', note);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('focus', note);
      window.removeEventListener('pagehide', note);
      window.removeEventListener('pageshow', note);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [signedIn, website]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!secure || checking || inFlight.current || signedIn) return;
    inFlight.current = true;
    setBusy(true);
    setMessage('');
    const form = event.currentTarget;
    const fields = new FormData(form);
    const mfa = challenge !== null;
    const generation = proofGeneration.current;
    try {
      const payload = mfa
        ? { challenge, factor: String(fields.get('factor') ?? '') }
        : {
            email: String(fields.get('email') ?? ''),
            password: String(fields.get('password') ?? '')
          };
      form.reset();
      const response = await fetch(
        mfa ? '/api/v1/auth/platform/mfa/verify' : '/api/v1/auth/platform/login',
        { ...requestOptions, body: JSON.stringify(payload) }
      );
      if (!response.ok) {
        setMessage(
          response.status === 429
            ? 'Too many attempts. Please wait before retrying.'
            : response.status === 401 || response.status === 403
              ? 'Sign-in could not be verified. Try again.'
              : 'Sign-in is currently unavailable.'
        );
        return;
      }
      if (generation !== proofGeneration.current || document.visibilityState !== 'visible') return;
      if (mfa) {
        setChallenge(null);
        await revalidate();
        return;
      }
      const result: unknown = await response.json();
      if (
        typeof result !== 'object' ||
        result === null ||
        !('challenge' in result) ||
        typeof result.challenge !== 'string' ||
        !result.challenge
      ) {
        setMessage('Sign-in is currently unavailable.');
        return;
      }
      if (generation === proofGeneration.current && document.visibilityState === 'visible')
        setChallenge(result.challenge);
    } catch {
      setMessage('Sign-in is currently unavailable.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <main
      className={signedIn ? ui.desk : ui.shell}
      data-login-realm={'admin'}
      data-login-busy={busy}
    >
      {!signedIn && (
        <div className={ui.motionField} data-motion-paused={motionPaused} aria-hidden="true">
          <svg
            className={ui.fieldWide}
            viewBox="0 0 1000 760"
            preserveAspectRatio="none"
            fill="currentColor"
            focusable="false"
            aria-hidden="true"
          >
            <g className={ui.cloud1}>
              <g className={ui.drift1}>
                <circle cx="249.2" cy="280.0" r="2.5" opacity="0.4" />
                <circle cx="216.9" cy="300.1" r="3.2" opacity="0.5" />
                <circle cx="237.8" cy="241.8" r="4.0" opacity="0.6" />
                <circle cx="257.8" cy="316.0" r="4.7" opacity="0.6" />
                <circle cx="193.2" cy="271.0" r="5.4" opacity="0.7" />
                <circle cx="274.6" cy="249.5" r="6.1" opacity="0.8" />
                <circle cx="221.7" cy="339.7" r="2.8" opacity="0.8" />
                <circle cx="209.7" cy="221.1" r="3.5" opacity="0.4" />
                <circle cx="289.8" cy="304.2" r="4.2" opacity="0.5" />
                <circle cx="177.9" cy="308.5" r="4.9" opacity="0.6" />
                <circle cx="262.5" cy="208.8" r="5.6" opacity="0.6" />
                <circle cx="255.3" cy="358.4" r="2.3" opacity="0.7" />
                <circle cx="173.7" cy="237.0" r="3.0" opacity="0.8" />
                <circle cx="306.9" cy="260.9" r="3.7" opacity="0.8" />
                <circle cx="191.1" cy="355.5" r="4.4" opacity="0.4" />
                <circle cx="224.9" cy="185.3" r="5.1" opacity="0.5" />
                <circle cx="297.2" cy="343.5" r="5.8" opacity="0.6" />
                <circle cx="151.3" cy="284.2" r="2.6" opacity="0.6" />
                <circle cx="296.1" cy="206.4" r="3.3" opacity="0.7" />
                <circle cx="230.9" cy="386.9" r="4.0" opacity="0.8" />
                <circle cx="176.9" cy="195.7" r="4.7" opacity="0.8" />
                <circle cx="327.0" cy="295.0" r="5.4" opacity="0.4" />
                <circle cx="157.0" cy="345.7" r="2.2" opacity="0.5" />
                <circle cx="256.3" cy="165.3" r="2.9" opacity="0.6" />
                <circle cx="284.3" cy="384.1" r="3.6" opacity="0.6" />
                <circle cx="138.6" cy="242.8" r="4.3" opacity="0.7" />
                <circle cx="328.6" cy="227.7" r="5.0" opacity="0.8" />
                <circle cx="194.5" cy="397.3" r="5.6" opacity="0.8" />
                <circle cx="198.8" cy="158.2" r="2.5" opacity="0.4" />
                <circle cx="331.3" cy="341.3" r="3.2" opacity="0.5" />
                <circle cx="128.0" cy="314.1" r="3.9" opacity="0.6" />
                <circle cx="295.8" cy="165.5" r="4.5" opacity="0.6" />
                <circle cx="254.3" cy="416.2" r="5.2" opacity="0.7" />
                <circle cx="143.4" cy="194.1" r="2.2" opacity="0.8" />
                <circle cx="352.2" cy="268.2" r="2.8" opacity="0.8" />
                <circle cx="154.0" cy="386.0" r="3.5" opacity="0.4" />
                <circle cx="235.6" cy="133.5" r="4.2" opacity="0.5" />
                <circle cx="317.4" cy="390.0" r="4.8" opacity="0.6" />
                <circle cx="111.3" cy="266.1" r="5.5" opacity="0.6" />
                <circle cx="335.3" cy="187.9" r="2.5" opacity="0.7" />
                <circle cx="212.2" cy="431.8" r="3.1" opacity="0.8" />
                <circle cx="166.3" cy="147.8" r="3.8" opacity="0.8" />
                <circle cx="360.9" cy="321.8" r="4.4" opacity="0.4" />
                <circle cx="117.5" cy="353.0" r="5.1" opacity="0.5" />
                <circle cx="281.4" cy="128.4" r="2.1" opacity="0.6" />
                <circle cx="285.9" cy="431.5" r="2.8" opacity="0.6" />
                <circle cx="111.6" cy="209.2" r="3.4" opacity="0.7" />
                <circle cx="366.9" cy="230.8" r="4.0" opacity="0.8" />
                <circle cx="164.5" cy="425.7" r="4.7" opacity="0.8" />
                <circle cx="205.4" cy="113.2" r="5.3" opacity="0.4" />
                <circle cx="351.0" cy="379.8" r="2.4" opacity="0.5" />
                <circle cx="92.4" cy="301.5" r="3.0" opacity="0.6" />
                <circle cx="329.1" cy="146.2" r="3.7" opacity="0.6" />
                <circle cx="240.3" cy="457.2" r="4.3" opacity="0.7" />
                <circle cx="131.2" cy="152.5" r="4.9" opacity="0.8" />
                <circle cx="384.0" cy="289.2" r="2.1" opacity="0.8" />
                <circle cx="118.9" cy="396.1" r="2.7" opacity="0.4" />
                <circle cx="256.0" cy="97.9" r="3.3" opacity="0.5" />
                <circle cx="321.9" cy="432.7" r="3.9" opacity="0.6" />
                <circle cx="84.4" cy="238.1" r="4.6" opacity="0.6" />
                <circle cx="370.5" cy="187.0" r="5.2" opacity="0.7" />
                <circle cx="186.5" cy="460.8" r="2.3" opacity="0.8" />
                <circle cx="169.3" cy="105.6" r="3.0" opacity="0.8" />
                <circle cx="381.9" cy="355.5" r="3.6" opacity="0.4" />
                <circle cx="83.4" cy="345.0" r="4.2" opacity="0.5" />
                <circle cx="311.1" cy="106.8" r="4.8" opacity="0.6" />
                <circle cx="275.9" cy="471.4" r="2.0" opacity="0.6" />
                <circle cx="97.0" cy="171.5" r="2.6" opacity="0.7" />
                <circle cx="398.5" cy="247.0" r="3.2" opacity="0.8" />
                <circle cx="132.1" cy="439.2" r="3.9" opacity="0.8" />
                <circle cx="221.9" cy="77.1" r="4.5" opacity="0.4" />
                <circle cx="358.8" cy="419.9" r="5.1" opacity="0.5" />
                <circle cx="64.5" cy="278.0" r="2.3" opacity="0.6" />
                <circle cx="362.7" cy="141.1" r="2.9" opacity="0.6" />
                <circle cx="218.2" cy="488.3" r="3.5" opacity="0.7" />
                <circle cx="130.5" cy="111.6" r="4.1" opacity="0.8" />
                <circle cx="407.2" cy="319.0" r="4.7" opacity="0.8" />
                <circle cx="85.3" cy="392.8" r="2.0" opacity="0.4" />
                <circle cx="282.7" cy="73.1" r="2.6" opacity="0.5" />
                <circle cx="315.8" cy="472.8" r="3.2" opacity="0.6" />
                <circle cx="66.8" cy="203.4" r="3.8" opacity="0.6" />
                <circle cx="402.8" cy="198.5" r="4.4" opacity="0.7" />
                <circle cx="156.3" cy="478.5" r="5.0" opacity="0.8" />
                <circle cx="181.9" cy="68.0" r="2.2" opacity="0.8" />
                <circle cx="393.4" cy="393.6" r="2.8" opacity="0.4" />
                <circle cx="53.8" cy="326.0" r="3.4" opacity="0.5" />
                <circle cx="343.6" cy="96.8" r="4.0" opacity="0.6" />
                <circle cx="257.3" cy="505.2" r="4.6" opacity="0.6" />
                <circle cx="92.1" cy="131.3" r="1.9" opacity="0.7" />
                <circle cx="424.4" cy="272.8" r="2.5" opacity="0.8" />
              </g>
            </g>
            <g className={ui.cloud2}>
              <g className={ui.drift2}>
                <circle cx="838.7" cy="170.0" r="2.1" opacity="0.4" />
                <circle cx="796.1" cy="187.1" r="2.8" opacity="0.5" />
                <circle cx="823.7" cy="137.5" r="3.4" opacity="0.6" />
                <circle cx="850.1" cy="200.7" r="4.0" opacity="0.6" />
                <circle cx="764.7" cy="162.4" r="4.6" opacity="0.7" />
                <circle cx="872.4" cy="144.0" r="5.2" opacity="0.8" />
                <circle cx="802.5" cy="220.9" r="2.3" opacity="0.8" />
                <circle cx="786.6" cy="119.8" r="2.9" opacity="0.4" />
                <circle cx="892.5" cy="190.7" r="3.5" opacity="0.5" />
                <circle cx="744.6" cy="194.3" r="4.1" opacity="0.6" />
                <circle cx="856.3" cy="109.4" r="4.7" opacity="0.6" />
                <circle cx="846.9" cy="236.8" r="2.0" opacity="0.7" />
                <circle cx="739.0" cy="133.4" r="2.6" opacity="0.8" />
                <circle cx="915.0" cy="153.7" r="3.1" opacity="0.8" />
                <circle cx="762.0" cy="234.3" r="3.7" opacity="0.4" />
                <circle cx="806.6" cy="89.4" r="4.3" opacity="0.5" />
                <circle cx="902.2" cy="224.1" r="4.9" opacity="0.6" />
                <circle cx="709.4" cy="173.6" r="2.2" opacity="0.6" />
                <circle cx="900.7" cy="107.3" r="2.8" opacity="0.7" />
                <circle cx="814.6" cy="261.1" r="3.3" opacity="0.8" />
                <circle cx="743.2" cy="98.2" r="3.9" opacity="0.8" />
                <circle cx="941.6" cy="182.8" r="4.5" opacity="0.4" />
                <circle cx="717.0" cy="226.0" r="1.9" opacity="0.5" />
                <circle cx="848.2" cy="72.3" r="2.4" opacity="0.6" />
                <circle cx="885.1" cy="258.7" r="3.0" opacity="0.6" />
                <circle cx="692.7" cy="138.3" r="3.6" opacity="0.7" />
                <circle cx="943.7" cy="125.4" r="4.1" opacity="0.8" />
                <circle cx="766.4" cy="269.9" r="4.7" opacity="0.8" />
                <circle cx="772.2" cy="66.2" r="2.1" opacity="0.4" />
                <circle cx="947.2" cy="222.2" r="2.7" opacity="0.5" />
                <circle cx="678.7" cy="199.1" r="3.2" opacity="0.6" />
                <circle cx="900.3" cy="72.5" r="3.8" opacity="0.6" />
                <circle cx="845.6" cy="286.1" r="4.3" opacity="0.7" />
                <circle cx="698.9" cy="96.8" r="1.8" opacity="0.8" />
                <circle cx="974.9" cy="160.0" r="2.3" opacity="0.8" />
                <circle cx="712.9" cy="260.3" r="2.9" opacity="0.4" />
                <circle cx="820.8" cy="45.2" r="3.4" opacity="0.5" />
                <circle cx="928.9" cy="263.7" r="4.0" opacity="0.6" />
                <circle cx="656.5" cy="158.2" r="4.5" opacity="0.6" />
                <circle cx="952.5" cy="91.5" r="2.0" opacity="0.7" />
                <circle cx="789.9" cy="299.3" r="2.6" opacity="0.8" />
                <circle cx="729.2" cy="57.4" r="3.1" opacity="0.8" />
                <circle cx="986.4" cy="205.6" r="3.6" opacity="0.4" />
                <circle cx="664.7" cy="232.2" r="4.1" opacity="0.5" />
                <circle cx="881.4" cy="40.8" r="1.7" opacity="0.6" />
                <circle cx="887.3" cy="299.0" r="2.3" opacity="0.6" />
                <circle cx="656.9" cy="109.7" r="2.8" opacity="0.7" />
                <circle cx="994.3" cy="128.1" r="3.3" opacity="0.8" />
                <circle cx="726.8" cy="294.1" r="3.8" opacity="0.8" />
                <circle cx="780.9" cy="27.9" r="4.3" opacity="0.4" />
                <circle cx="973.3" cy="255.0" r="2.0" opacity="0.5" />
                <circle cx="631.5" cy="188.3" r="2.5" opacity="0.6" />
                <circle cx="944.3" cy="56.0" r="3.0" opacity="0.6" />
                <circle cx="827.1" cy="321.0" r="3.5" opacity="0.7" />
                <circle cx="682.9" cy="61.4" r="4.0" opacity="0.8" />
                <circle cx="1016.9" cy="177.9" r="1.7" opacity="0.8" />
                <circle cx="666.6" cy="268.9" r="2.2" opacity="0.4" />
                <circle cx="847.7" cy="14.9" r="2.7" opacity="0.5" />
                <circle cx="934.8" cy="300.1" r="3.2" opacity="0.6" />
                <circle cx="621.1" cy="134.3" r="3.7" opacity="0.6" />
              </g>
            </g>
            <g className={ui.cloud3}>
              <g className={ui.drift3}>
                <circle cx="645.6" cy="625.0" r="2.2" opacity="0.4" />
                <circle cx="564.6" cy="636.6" r="2.8" opacity="0.5" />
                <circle cx="617.0" cy="603.0" r="3.5" opacity="0.6" />
                <circle cx="667.3" cy="645.7" r="4.1" opacity="0.6" />
                <circle cx="504.9" cy="619.8" r="4.7" opacity="0.7" />
                <circle cx="709.6" cy="607.4" r="5.3" opacity="0.8" />
                <circle cx="576.7" cy="659.4" r="2.4" opacity="0.8" />
                <circle cx="546.5" cy="591.0" r="3.0" opacity="0.4" />
                <circle cx="747.8" cy="639.0" r="3.7" opacity="0.5" />
                <circle cx="466.7" cy="641.4" r="4.3" opacity="0.6" />
                <circle cx="679.1" cy="584.0" r="4.9" opacity="0.6" />
                <circle cx="661.1" cy="670.2" r="2.0" opacity="0.7" />
                <circle cx="456.1" cy="600.2" r="2.6" opacity="0.8" />
                <circle cx="790.5" cy="614.0" r="3.3" opacity="0.8" />
                <circle cx="499.8" cy="668.5" r="3.9" opacity="0.4" />
                <circle cx="584.5" cy="570.4" r="4.5" opacity="0.5" />
                <circle cx="766.3" cy="661.6" r="5.1" opacity="0.6" />
                <circle cx="399.7" cy="627.4" r="2.3" opacity="0.6" />
                <circle cx="763.4" cy="582.6" r="2.9" opacity="0.7" />
                <circle cx="599.7" cy="686.6" r="3.5" opacity="0.8" />
                <circle cx="464.0" cy="576.4" r="4.1" opacity="0.8" />
                <circle cx="841.2" cy="633.6" r="4.7" opacity="0.4" />
                <circle cx="414.1" cy="662.9" r="1.9" opacity="0.5" />
                <circle cx="663.5" cy="558.9" r="2.5" opacity="0.6" />
                <circle cx="733.8" cy="685.0" r="3.1" opacity="0.6" />
                <circle cx="368.0" cy="603.6" r="3.7" opacity="0.7" />
                <circle cx="845.1" cy="594.8" r="4.3" opacity="0.8" />
                <circle cx="508.1" cy="692.6" r="4.9" opacity="0.8" />
                <circle cx="519.1" cy="554.8" r="2.2" opacity="0.4" />
                <circle cx="851.9" cy="660.3" r="2.8" opacity="0.5" />
                <circle cx="341.3" cy="644.7" r="3.4" opacity="0.6" />
                <circle cx="762.7" cy="559.0" r="3.9" opacity="0.6" />
                <circle cx="658.6" cy="703.5" r="4.5" opacity="0.7" />
                <circle cx="379.8" cy="575.5" r="1.9" opacity="0.8" />
                <circle cx="904.5" cy="618.2" r="2.5" opacity="0.8" />
                <circle cx="406.4" cy="686.1" r="3.0" opacity="0.4" />
                <circle cx="611.5" cy="540.6" r="3.6" opacity="0.5" />
                <circle cx="817.0" cy="688.4" r="4.2" opacity="0.6" />
                <circle cx="299.2" cy="617.0" r="4.7" opacity="0.6" />
                <circle cx="861.9" cy="571.9" r="2.1" opacity="0.7" />
                <circle cx="552.7" cy="712.5" r="2.7" opacity="0.8" />
                <circle cx="437.4" cy="548.8" r="3.3" opacity="0.8" />
                <circle cx="926.3" cy="649.1" r="3.8" opacity="0.4" />
                <circle cx="314.8" cy="667.1" r="4.4" opacity="0.5" />
                <circle cx="726.7" cy="537.6" r="1.8" opacity="0.6" />
                <circle cx="738.0" cy="712.3" r="2.4" opacity="0.6" />
                <circle cx="300.0" cy="584.2" r="2.9" opacity="0.7" />
                <circle cx="941.4" cy="596.6" r="3.5" opacity="0.8" />
                <circle cx="432.8" cy="709.0" r="4.0" opacity="0.8" />
                <circle cx="535.7" cy="528.9" r="4.6" opacity="0.4" />
                <circle cx="901.5" cy="682.5" r="2.1" opacity="0.5" />
                <circle cx="251.7" cy="637.4" r="2.6" opacity="0.6" />
                <circle cx="846.3" cy="547.9" r="3.2" opacity="0.6" />
                <circle cx="623.4" cy="727.2" r="3.7" opacity="0.7" />
                <circle cx="349.3" cy="551.5" r="4.3" opacity="0.8" />
                <circle cx="984.3" cy="630.3" r="1.8" opacity="0.8" />
                <circle cx="318.5" cy="691.9" r="2.3" opacity="0.4" />
                <circle cx="662.7" cy="520.0" r="2.9" opacity="0.5" />
                <circle cx="828.2" cy="713.0" r="3.4" opacity="0.6" />
                <circle cx="231.8" cy="600.8" r="3.9" opacity="0.6" />
                <circle cx="950.5" cy="571.4" r="4.5" opacity="0.7" />
                <circle cx="488.2" cy="729.2" r="2.0" opacity="0.8" />
                <circle cx="444.9" cy="524.5" r="2.6" opacity="0.8" />
                <circle cx="979.1" cy="668.5" r="3.1" opacity="0.4" />
                <circle cx="229.1" cy="662.5" r="3.6" opacity="0.5" />
                <circle cx="801.2" cy="525.1" r="4.2" opacity="0.6" />
                <circle cx="712.6" cy="735.3" r="1.7" opacity="0.6" />
                <circle cx="263.4" cy="562.4" r="2.3" opacity="0.7" />
                <circle cx="1020.7" cy="606.0" r="2.8" opacity="0.8" />
                <circle cx="351.6" cy="716.8" r="3.3" opacity="0.8" />
                <circle cx="577.2" cy="508.0" r="3.8" opacity="0.4" />
                <circle cx="920.9" cy="705.7" r="4.4" opacity="0.5" />
                <circle cx="181.6" cy="623.8" r="2.0" opacity="0.6" />
                <circle cx="930.9" cy="544.9" r="2.5" opacity="0.6" />
                <circle cx="567.8" cy="745.1" r="3.0" opacity="0.7" />
                <circle cx="347.4" cy="527.9" r="3.5" opacity="0.8" />
                <circle cx="1042.6" cy="647.5" r="4.1" opacity="0.8" />
                <circle cx="234.0" cy="690.0" r="1.7" opacity="0.4" />
                <circle cx="729.9" cy="505.7" r="2.2" opacity="0.5" />
                <circle cx="812.9" cy="736.1" r="2.7" opacity="0.6" />
              </g>
            </g>
          </svg>
          <svg
            className={ui.fieldTall}
            viewBox="0 0 360 860"
            preserveAspectRatio="none"
            fill="currentColor"
            focusable="false"
            aria-hidden="true"
          >
            <g className={ui.cloud1}>
              <g className={ui.drift1}>
                <circle cx="98.3" cy="140.0" r="1.9" opacity="0.4" />
                <circle cx="79.4" cy="154.2" r="2.5" opacity="0.5" />
                <circle cx="91.6" cy="113.0" r="3.0" opacity="0.6" />
                <circle cx="103.4" cy="165.5" r="3.6" opacity="0.6" />
                <circle cx="65.4" cy="133.7" r="4.1" opacity="0.7" />
                <circle cx="113.3" cy="118.4" r="4.7" opacity="0.8" />
                <circle cx="82.2" cy="182.2" r="2.1" opacity="0.8" />
                <circle cx="75.1" cy="98.3" r="2.6" opacity="0.4" />
                <circle cx="122.3" cy="157.1" r="3.2" opacity="0.5" />
                <circle cx="56.4" cy="160.2" r="3.7" opacity="0.6" />
                <circle cx="106.2" cy="89.7" r="4.2" opacity="0.6" />
                <circle cx="102.0" cy="195.5" r="1.7" opacity="0.7" />
                <circle cx="54.0" cy="109.6" r="2.3" opacity="0.8" />
                <circle cx="132.3" cy="126.5" r="2.8" opacity="0.8" />
                <circle cx="64.2" cy="193.4" r="3.3" opacity="0.4" />
                <circle cx="84.0" cy="73.1" r="3.8" opacity="0.5" />
                <circle cx="126.6" cy="184.9" r="4.3" opacity="0.6" />
                <circle cx="40.8" cy="143.0" r="1.9" opacity="0.6" />
                <circle cx="125.9" cy="88.0" r="2.5" opacity="0.7" />
                <circle cx="87.6" cy="215.6" r="3.0" opacity="0.8" />
                <circle cx="55.8" cy="80.4" r="3.5" opacity="0.8" />
                <circle cx="144.1" cy="150.6" r="4.0" opacity="0.4" />
                <circle cx="44.1" cy="186.4" r="1.6" opacity="0.5" />
                <circle cx="102.5" cy="58.9" r="2.1" opacity="0.6" />
                <circle cx="119.0" cy="213.6" r="2.6" opacity="0.6" />
                <circle cx="33.3" cy="113.7" r="3.1" opacity="0.7" />
                <circle cx="145.0" cy="103.0" r="3.6" opacity="0.8" />
                <circle cx="66.2" cy="222.9" r="4.1" opacity="0.8" />
                <circle cx="68.7" cy="53.9" r="1.9" opacity="0.4" />
                <circle cx="146.6" cy="183.3" r="2.3" opacity="0.5" />
                <circle cx="27.1" cy="164.1" r="2.8" opacity="0.6" />
                <circle cx="125.7" cy="59.1" r="3.3" opacity="0.6" />
                <circle cx="101.4" cy="236.3" r="3.8" opacity="0.7" />
                <circle cx="36.1" cy="79.2" r="1.6" opacity="0.8" />
                <circle cx="158.9" cy="131.7" r="2.0" opacity="0.8" />
                <circle cx="42.4" cy="215.0" r="2.5" opacity="0.4" />
                <circle cx="90.3" cy="36.4" r="3.0" opacity="0.5" />
                <circle cx="138.5" cy="217.8" r="3.5" opacity="0.6" />
                <circle cx="17.2" cy="130.2" r="3.9" opacity="0.6" />
                <circle cx="149.0" cy="74.9" r="1.8" opacity="0.7" />
                <circle cx="76.6" cy="247.3" r="2.2" opacity="0.8" />
                <circle cx="49.6" cy="46.5" r="2.7" opacity="0.8" />
                <circle cx="164.0" cy="169.5" r="3.2" opacity="0.4" />
                <circle cx="20.9" cy="191.6" r="3.6" opacity="0.5" />
                <circle cx="117.3" cy="32.8" r="1.5" opacity="0.6" />
              </g>
            </g>
            <g className={ui.cloud2}>
              <g className={ui.drift2}>
                <circle cx="298.0" cy="183.0" r="1.7" opacity="0.4" />
                <circle cx="277.6" cy="204.4" r="2.1" opacity="0.5" />
                <circle cx="290.7" cy="142.3" r="2.6" opacity="0.6" />
                <circle cx="303.4" cy="221.3" r="3.0" opacity="0.6" />
                <circle cx="262.6" cy="173.5" r="3.5" opacity="0.7" />
                <circle cx="314.0" cy="150.5" r="3.9" opacity="0.8" />
                <circle cx="280.6" cy="246.5" r="1.8" opacity="0.8" />
                <circle cx="273.0" cy="120.3" r="2.2" opacity="0.4" />
                <circle cx="323.7" cy="208.8" r="2.7" opacity="0.5" />
                <circle cx="252.9" cy="213.4" r="3.1" opacity="0.6" />
                <circle cx="306.4" cy="107.2" r="3.5" opacity="0.6" />
                <circle cx="301.8" cy="266.5" r="1.5" opacity="0.7" />
                <circle cx="250.3" cy="137.2" r="1.9" opacity="0.8" />
                <circle cx="334.4" cy="162.6" r="2.3" opacity="0.8" />
                <circle cx="261.3" cy="263.4" r="2.8" opacity="0.4" />
                <circle cx="282.6" cy="82.2" r="3.2" opacity="0.5" />
                <circle cx="328.3" cy="250.6" r="3.6" opacity="0.6" />
                <circle cx="236.1" cy="187.5" r="1.6" opacity="0.6" />
                <circle cx="327.6" cy="104.7" r="2.1" opacity="0.7" />
                <circle cx="286.4" cy="296.9" r="2.5" opacity="0.8" />
                <circle cx="252.3" cy="93.3" r="2.9" opacity="0.8" />
                <circle cx="347.2" cy="199.0" r="3.3" opacity="0.4" />
                <circle cx="239.7" cy="252.9" r="1.4" opacity="0.5" />
                <circle cx="302.5" cy="60.9" r="1.8" opacity="0.6" />
                <circle cx="320.2" cy="293.8" r="2.2" opacity="0.6" />
                <circle cx="228.1" cy="143.4" r="2.6" opacity="0.7" />
                <circle cx="348.2" cy="127.3" r="3.0" opacity="0.8" />
                <circle cx="263.4" cy="307.9" r="3.4" opacity="0.8" />
                <circle cx="266.1" cy="53.3" r="1.5" opacity="0.4" />
                <circle cx="349.9" cy="248.2" r="1.9" opacity="0.5" />
                <circle cx="221.4" cy="219.3" r="2.3" opacity="0.6" />
                <circle cx="327.4" cy="61.2" r="2.7" opacity="0.6" />
                <circle cx="301.2" cy="328.0" r="3.1" opacity="0.7" />
                <circle cx="231.1" cy="91.5" r="1.3" opacity="0.8" />
                <circle cx="363.1" cy="170.5" r="1.7" opacity="0.8" />
                <circle cx="237.8" cy="295.9" r="2.1" opacity="0.4" />
                <circle cx="289.4" cy="27.1" r="2.5" opacity="0.5" />
              </g>
            </g>
            <g className={ui.cloud3}>
              <g className={ui.drift3}>
                <circle cx="196.1" cy="665.0" r="1.7" opacity="0.4" />
                <circle cx="164.0" cy="694.4" r="2.1" opacity="0.5" />
                <circle cx="184.8" cy="609.0" r="2.6" opacity="0.6" />
                <circle cx="204.7" cy="717.7" r="3.1" opacity="0.6" />
                <circle cx="140.4" cy="651.9" r="3.6" opacity="0.7" />
                <circle cx="221.4" cy="620.3" r="4.0" opacity="0.8" />
                <circle cx="168.8" cy="752.5" r="1.8" opacity="0.8" />
                <circle cx="156.9" cy="578.7" r="2.3" opacity="0.4" />
                <circle cx="236.5" cy="700.5" r="2.7" opacity="0.5" />
                <circle cx="125.3" cy="706.8" r="3.2" opacity="0.6" />
                <circle cx="209.3" cy="560.7" r="3.7" opacity="0.6" />
                <circle cx="202.2" cy="780.0" r="1.5" opacity="0.7" />
                <circle cx="121.1" cy="602.0" r="2.0" opacity="0.8" />
                <circle cx="253.4" cy="637.0" r="2.4" opacity="0.8" />
                <circle cx="138.4" cy="775.7" r="2.9" opacity="0.4" />
                <circle cx="171.9" cy="526.3" r="3.3" opacity="0.5" />
                <circle cx="243.8" cy="758.0" r="3.8" opacity="0.6" />
                <circle cx="98.8" cy="671.1" r="1.7" opacity="0.6" />
                <circle cx="242.7" cy="557.2" r="2.2" opacity="0.7" />
                <circle cx="177.9" cy="821.7" r="2.6" opacity="0.8" />
                <circle cx="124.3" cy="541.5" r="3.0" opacity="0.8" />
                <circle cx="273.5" cy="687.0" r="3.5" opacity="0.4" />
                <circle cx="104.5" cy="761.3" r="1.4" opacity="0.5" />
                <circle cx="203.2" cy="497.0" r="1.9" opacity="0.6" />
                <circle cx="231.0" cy="817.6" r="2.3" opacity="0.6" />
                <circle cx="86.2" cy="610.5" r="2.8" opacity="0.7" />
                <circle cx="275.0" cy="588.3" r="3.2" opacity="0.8" />
                <circle cx="141.7" cy="836.9" r="3.6" opacity="0.8" />
                <circle cx="146.0" cy="486.5" r="1.6" opacity="0.4" />
                <circle cx="277.7" cy="754.8" r="2.1" opacity="0.5" />
                <circle cx="75.7" cy="715.0" r="2.5" opacity="0.6" />
                <circle cx="242.4" cy="497.3" r="2.9" opacity="0.6" />
                <circle cx="201.2" cy="864.6" r="3.3" opacity="0.7" />
                <circle cx="90.9" cy="539.1" r="1.4" opacity="0.8" />
                <circle cx="298.5" cy="647.8" r="1.8" opacity="0.8" />
                <circle cx="101.5" cy="820.4" r="2.2" opacity="0.4" />
                <circle cx="182.6" cy="450.4" r="2.7" opacity="0.5" />
                <circle cx="263.9" cy="826.1" r="3.1" opacity="0.6" />
                <circle cx="59.0" cy="644.7" r="3.5" opacity="0.6" />
                <circle cx="281.7" cy="530.0" r="1.6" opacity="0.7" />
                <circle cx="159.3" cy="887.5" r="2.0" opacity="0.8" />
                <circle cx="113.7" cy="471.3" r="2.4" opacity="0.8" />
                <circle cx="307.2" cy="726.2" r="2.8" opacity="0.4" />
                <circle cx="65.2" cy="772.0" r="3.2" opacity="0.5" />
                <circle cx="228.2" cy="442.8" r="1.3" opacity="0.6" />
                <circle cx="232.6" cy="887.0" r="1.8" opacity="0.6" />
                <circle cx="59.3" cy="561.2" r="2.2" opacity="0.7" />
                <circle cx="313.1" cy="592.9" r="2.6" opacity="0.8" />
                <circle cx="111.9" cy="878.5" r="3.0" opacity="0.8" />
                <circle cx="152.6" cy="420.6" r="3.4" opacity="0.4" />
                <circle cx="297.3" cy="811.2" r="1.5" opacity="0.5" />
                <circle cx="40.2" cy="696.5" r="1.9" opacity="0.6" />
                <circle cx="275.5" cy="469.0" r="2.3" opacity="0.6" />
                <circle cx="187.3" cy="924.7" r="2.7" opacity="0.7" />
                <circle cx="78.9" cy="478.2" r="3.1" opacity="0.8" />
                <circle cx="330.1" cy="678.5" r="1.3" opacity="0.8" />
                <circle cx="66.7" cy="835.1" r="1.7" opacity="0.4" />
                <circle cx="202.9" cy="398.2" r="2.1" opacity="0.5" />
                <circle cx="268.3" cy="888.8" r="2.5" opacity="0.6" />
                <circle cx="32.4" cy="603.5" r="2.9" opacity="0.6" />
                <circle cx="316.7" cy="528.8" r="3.3" opacity="0.7" />
                <circle cx="133.8" cy="930.0" r="1.5" opacity="0.8" />
                <circle cx="116.7" cy="409.4" r="1.9" opacity="0.8" />
              </g>
            </g>
          </svg>
        </div>
      )}
      {!signedIn && (
        <aside className={ui.visual} aria-label="Portal artwork and animation">
          <div className={ui.visualAura} aria-hidden="true">
            <i className={ui.auraOne} />
            <i className={ui.auraTwo} />
          </div>
          <div className={ui.mast} aria-hidden="true">
            <i />
            EXGYM <b>/</b> CONTROL
          </div>

          <div className={ui.caption} aria-hidden="true">
            <span>02 / ADMINISTRATION</span>
            <strong>
              Platform
              <br />
              control.
            </strong>
          </div>
          <details className={ui.motionControls}>
            <summary>Motion preferences</summary>
            <label>
              <input
                type="checkbox"
                checked={motionPaused}
                onChange={(e) => setMotionPaused(e.currentTarget.checked)}
              />{' '}
              Reduce decorative motion
            </label>
          </details>
          <p className={ui.reducedNote}>Motion reduced by your device preference.</p>
        </aside>
      )}
      <div className={signedIn ? ui.deskContent : ui.panel}>
        <p className="text-sm font-semibold uppercase tracking-wide text-cyan-300">
          ExGYM · Platform administration
        </p>
        <h1 className="mt-2 text-3xl font-bold">
          {signedIn ? 'Platform workspace' : 'Super Admin sign-in'}
        </h1>
        <p className="mt-4 text-slate-300">
          {signedIn
            ? 'Manage authorized platform operations.'
            : 'Restricted to authorized platform administrators. Multi-factor authentication is required.'}
        </p>
        {secure && checking && <p role="status" className={ui.edgeStatus}>Checking your current session…</p>}
        {unavailable && !message && (
          <div role="alert" className={ui.edgeAlert}>
            <p>Your session could not be checked.</p>
            <button type="button" className={ui.inlineAction} onClick={() => void revalidate()}>
              Retry session check
            </button>
          </div>
        )}
        {!secure && (
          <p role="status" className={ui.edgeAlert}>
            Sign-in requires a secure HTTPS connection.
          </p>
        )}
        {signedIn && website && (
          <p className={ui.edgeStatus}>
            For your privacy, leaving or returning to this workspace may clear unsaved form fields.
            Submit work before switching away.
          </p>
        )}
        {signedIn && website && workspaceCleared && (
          <p role="status" className={ui.edgeStatus}>
            Any unsaved workspace fields were cleared for privacy. Review saved records before
            repeating work.
          </p>
        )}
        {signedIn ? (
          website ? (
            <PlatformDesk />
          ) : (
            <p role="status" className="mt-8 rounded-md border border-cyan-300 p-4">
              Identity verified. Platform administration features are not available in this phase.
            </p>
          )
        ) : (
          <form className="mt-8 space-y-5" onSubmit={submit}>
            <fieldset disabled={!secure || busy || checking} className={ui.formFields}>
              <div key={challenge === null ? 'creds' : 'mfa'} className={ui.stepFields}>
                {challenge === null ? (
                  <>
                    <label className="block font-medium">
                      Email
                      <input
                        required
                        name="email"
                        type="email"
                        autoComplete="username"
                        className={inputClass}
                      />
                    </label>
                    <label className="block font-medium">
                      Password
                      <div className={ui.passwordWrap}>
                        <input
                          required
                          name="password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          className={inputClass}
                        />
                        <button
                          type="button"
                          className={ui.pwToggle}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          aria-pressed={showPassword}
                          onClick={() => setShowPassword((prev) => !prev)}
                        >
                          {showPassword ? 'Hide' : 'Show'}
                        </button>
                      </div>
                    </label>
                  </>
                ) : (
                  <label className="block font-medium">
                    Authenticator code
                    <input
                      type="password"
                      ref={factorInput}
                      required
                      name="factor"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      className={inputClass}
                    />
                  </label>
                )}
              </div>
              <button className={buttonClass} aria-busy={busy} type="submit">
                {busy
                  ? 'Verifying…'
                  : challenge === null
                    ? 'Continue to MFA'
                    : 'Verify and sign in'}
              </button>
            </fieldset>
            {challenge !== null && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setChallenge(null);
                  setMessage('');
                }}
                className={ui.inlineAction}
              >
                Start again
              </button>
            )}
          </form>
        )}
        {!signedIn && (
          <div className={ui.edgePortalNote}>
            Gym owners and staff should sign in on the <strong>Gym Portal</strong>. Members sign
            in exclusively on the <strong>ExGYM Android app</strong>.
          </div>
        )}
        {signedIn && (
          <a
            href={nextPath ?? '/dashboard'}
            className={`${ui.primaryAction} mt-4`}
          >
            Open Super Admin Dashboard
          </a>
        )}
        {signedIn && (
          <button
            type="button"
            className={buttonClass + ' mt-5'}
            onClick={async () => {
              setMessage('');
              setWorkspaceCleared(false);
              if (!(await logout()))
                setMessage('Sign-out could not be completed. Retry on the secure connection.');
            }}
          >
            Sign out / switch account
          </button>
        )}
        {message && (
          <p role="alert" className={ui.edgeAlert}>
            {message}
          </p>
        )}
        <div className={ui.linkRow}>
          <a href="/recover" className={ui.navLink}>
            Enrollment and recovery
          </a>
          <a href="/" className={ui.navLinkMuted}>
            Return to portal
          </a>
        </div>
      </div>
    </main>
  );
}
