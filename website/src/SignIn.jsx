import { useState } from 'react';
import { API, APK } from './config.js';

const WORDS = {
  code_just_sent: 'A code was just sent. Please use that one.',
  network: 'We could not reach the server. Please try again in a little while.',
  phone: 'Type your 10 digit mobile number.',
};
async function send(path, body) {
  let r;
  try {
    r = await fetch(API + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new Error('network');
  }
  const data = await r.json().catch(() => null);
  if (!r.ok || !data) throw new Error(data?.error?.code || 'network');
  return data;
}

/** Same phone login as the app. The website only needs to know it worked, so it keeps no login. */
export function SignIn() {
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState('phone');
  const [test, setTest] = useState('');
  const [bad, setBad] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (step === 'phone' && !/^[6-9]\d{9}$/.test(phone)) return setBad(WORDS.phone);
    setBad('');
    setBusy(true);
    try {
      if (step === 'phone') {
        const r = await send('/v1/auth/otp', { phone });
        setTest(r.devCode || '');
        setStep('code');
      } else {
        const r = await send('/v1/auth/verify', { phone, code, device: 'Website' });
        send('/v1/auth/logout', { refreshToken: r.refreshToken }).catch(() => {});
        setStep('done');
      }
    } catch (err) {
      if (err.message === 'code_just_sent') setStep('code');
      setBad(WORDS[err.message] || (step === 'code' ? 'That code did not work. Please check it.' : 'That did not work. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  if (step === 'done')
    return (
      <section className="wrap sign">
        <h1>You are in. Get the app.</h1>
        <a className="btn dark big" href={APK} download>Download for Android</a>
        <ol>
          <li>Open the file when it has downloaded.</li>
          <li>If your phone asks, allow installing from this browser.</li>
          <li>Open Quick Video and sign in with +91 {phone}.</li>
        </ol>
      </section>
    );
  return (
    <section className="wrap sign">
      <h1>{step === 'phone' ? 'Sign in and get the app' : 'Type the code'}</h1>
      <p className="sub">{step === 'phone' ? 'New here? The same step makes your account.' : `We sent it to +91 ${phone}.`}</p>
      <form onSubmit={submit} noValidate>
        {step === 'phone' ? (
          <label>Mobile number
            <span className="field"><b>+91</b><input key="p" autoFocus inputMode="numeric" autoComplete="tel-national" maxLength={10} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} /></span>
          </label>
        ) : (
          <label>6 digit code
            <span className="field"><input key="c" autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} /></span>
          </label>
        )}
        {test && step === 'code' && <p className="note">Test code: {test}</p>}
        {bad && <p className="bad" role="alert">{bad}</p>}
        <button className="btn dark big" disabled={busy || (step === 'code' && code.length < 6)}>{busy ? 'Please wait' : step === 'phone' ? 'Send code' : 'Sign in'}</button>
        {step === 'code' && <button type="button" className="link" onClick={() => { setStep('phone'); setCode(''); setBad(''); }}>Change number</button>}
      </form>
    </section>
  );
}
