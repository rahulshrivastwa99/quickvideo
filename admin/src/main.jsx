import { StrictMode, useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@fontsource/baloo-2/500.css';
import '@fontsource/baloo-2/700.css';
import '@fontsource/baloo-2/800.css';
import './style.css';
import { api, why } from './api';
import { Customer, Customers, Overview, Payments, Pricing, Reels, Settings } from './pages';
import { Ui } from './ui';

let onSignedOut = () => {};
const check = (e) => e.status === 401 && onSignedOut();
const client = new QueryClient({
  queryCache: new QueryCache({ onError: check }),
  mutationCache: new MutationCache({ onError: check }),
  defaultOptions: { queries: { retry: (n, e) => n < 1 && e.status !== 401, staleTime: 5000 } },
});
const TABS = [
  ['', 'Today'],
  ['customers', 'Customers'],
  ['pricing', 'Pricing'],
  ['payments', 'Payments'],
  ['reels', 'Reels'],
  ['settings', 'Settings'],
];
const here = () => location.hash.slice(1);
const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY;

function Human({ onToken }) {
  const box = useRef(null);
  useEffect(() => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.onload = () =>
      window.turnstile.render(box.current, {
        sitekey: SITE_KEY,
        callback: onToken,
        'expired-callback': () => onToken(''),
      });
    document.head.append(s);
    return () => s.remove();
  }, [onToken]);
  return <div ref={box} />;
}

function Login({ done }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [human, setHuman] = useState('');
  const [bad, setBad] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <div className="login">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setBad('');
          try {
            await api('POST', '/login', { email, password, ...(human && { human }) });
            done();
          } catch (err) {
            setBad(why(err));
            setBusy(false);
          }
        }}
      >
        <h1>Quick Video Admin</h1>
        <label>
          Email
          <input
            type="email"
            required
            autoComplete="username"
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          Password
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {SITE_KEY ? <Human onToken={setHuman} /> : null}
        {bad ? (
          <p role="alert" style={{ color: 'var(--red)', fontWeight: 700 }}>
            {bad}
          </p>
        ) : null}
        <button className="btn main" disabled={busy || (SITE_KEY && !human)}>
          {busy ? 'Signing in' : 'Sign in'}
        </button>
      </form>
    </div>
  );
}

function App() {
  const [inside, setInside] = useState(null);
  const [page, setPage] = useState(here());
  const [note, setNote] = useState(null);
  const go = useCallback((p) => {
    location.hash = p;
    scrollTo(0, 0);
  }, []);
  const toast = useCallback((text, bad = false) => setNote({ text, bad }), []);
  useEffect(() => {
    onSignedOut = () => {
      client.clear();
      setInside(false);
    };
    const f = () => setPage(here());
    addEventListener('hashchange', f);
    api('GET', '/me').then(
      () => setInside(true),
      () => setInside(false),
    );
    return () => removeEventListener('hashchange', f);
  }, []);
  useEffect(() => {
    if (!note) return;
    const id = setTimeout(() => setNote(null), 3500);
    return () => clearTimeout(id);
  }, [note]);
  if (inside === null) return null;
  if (!inside) return <Login done={() => setInside(true)} />;
  const [tab, id] = page.split('/');
  return (
    <Ui.Provider value={{ toast }}>
      <header className="top">
        <div>
          <strong>Quick Video</strong>
          <nav aria-label="Main">
            {TABS.map(([k, name]) => (
              <a key={k} href={`#${k}`} aria-current={tab === k ? 'page' : undefined}>
                {name}
              </a>
            ))}
          </nav>
          <button
            className="btn text"
            onClick={async () => {
              await api('POST', '/logout', {}).catch(() => {});
              onSignedOut();
            }}
          >
            Sign out
          </button>
        </div>
      </header>
      <main>
        {tab === 'customers' ? (
          id ? (
            <Customer key={id} id={id} go={go} />
          ) : (
            <Customers go={go} />
          )
        ) : null}
        {tab === 'pricing' ? <Pricing /> : null}
        {tab === 'payments' ? <Payments go={go} /> : null}
        {tab === 'reels' ? <Reels go={go} /> : null}
        {tab === 'settings' ? <Settings /> : null}
        {!TABS.some(([k]) => k && k === tab) ? <Overview /> : null}
      </main>
      {note ? (
        <div className={`toast ${note.bad ? 'no' : ''}`} role="status">
          {note.text}
        </div>
      ) : null}
    </Ui.Provider>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
