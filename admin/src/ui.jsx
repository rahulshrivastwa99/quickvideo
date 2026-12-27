import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, why } from './api';

export const Ui = createContext(null);
export const useUi = () => useContext(Ui);

export const useLoad = (path, options) =>
  useQuery({ queryKey: [path], queryFn: () => api('GET', path), ...options });

/** Shows a skeleton while loading and a clear way forward when it fails. */
export function Load({ q, children }) {
  if (q.data) return children(q.data);
  if (q.isError)
    return (
      <div className="note row" role="alert">
        <span>{why(q.error)}</span>
        <button className="btn" onClick={() => q.refetch()}>
          Try again
        </button>
      </div>
    );
  return <div className="sk" aria-label="Loading" />;
}

/** Runs a change once at a time and tells how it went. */
export function useAct() {
  const { toast } = useUi();
  const [busy, setBusy] = useState(false);
  const act = async (fn, done = 'Saved') => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await fn();
      if (done) toast(done);
      return r ?? true;
    } catch (e) {
      toast(why(e), true);
    } finally {
      setBusy(false);
    }
  };
  return [busy, act];
}

export function Ask({ title, children, yes, danger, onYes, onNo }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog ref={ref} onCancel={onNo} aria-label={title}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          onYes();
        }}
      >
        <h2>{title}</h2>
        {children}
        <div className="row">
          <button className={`btn ${danger ? 'bad' : 'main'}`}>{yes}</button>
          <button type="button" className="btn text" onClick={onNo}>
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  );
}
export const when = (d) =>
  d
    ? new Date(d).toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
      })
    : 'Never';
export const phone = (p) => p.replace(/^\+91(\d{5})(\d{5})$/, '+91 $1 $2');

const STATE = {
  ready: ['Ready', 'ok'],
  failed: ['Failed', 'no'],
  needs_check: ['Waiting for customer', ''],
  analysing: ['Listening', 'key'],
  queued: ['In line', 'key'],
  rendering: ['Making', 'key'],
  draft: ['Not sent', ''],
};
export const State = ({ s }) => <span className={`tag ${STATE[s][1]}`}>{STATE[s][0]}</span>;

export function Pages({ page, total, size, go }) {
  if (total <= size) return null;
  return (
    <div className="row">
      <button className="btn" disabled={page === 1} onClick={() => go(page - 1)}>
        Newer
      </button>
      <span>
        {page} of {Math.ceil(total / size)}
      </span>
      <button className="btn" disabled={page * size >= total} onClick={() => go(page + 1)}>
        Older
      </button>
    </div>
  );
}

const STYLES = { bazaar: 'Bazaar', shringar: 'Shringar', saaf: 'Saaf' };
const NUMBERS = [
  ['maxShops', 'Shops', 1, 20],
  ['maxClipSeconds', 'Longest video, seconds', 10, 30],
  ['maxPhotos', 'Photos in a reel', 1, 10],
  ['freeChanges', 'Free changes per reel', 0, 20],
  ['activeReels', 'Reels at the same time', 1, 10],
];
/** With defaults given, only what differs from them is kept, so later changes for everyone still reach this customer. */
export function FeatureForm({ value, defaults, onSave, busy }) {
  const [f, setF] = useState({ ...defaults, ...value });
  const set = (k, v) => setF({ ...f, [k]: v });
  const same = (k) => !defaults || JSON.stringify(defaults[k]) === JSON.stringify(f[k]);
  const Own = ({ k }) => (same(k) ? null : <span className="tag key">Changed</span>);
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(defaults ? Object.fromEntries(Object.entries(f).filter(([k]) => !same(k))) : f);
      }}
    >
      <div className="pair">
        {NUMBERS.map(([k, name, min, max]) => (
          <label key={k}>
            {name} <Own k={k} />
            <input
              type="number"
              required
              min={min}
              max={max}
              value={f[k]}
              onChange={(e) => set(k, e.target.value === '' ? '' : Number(e.target.value))}
            />
          </label>
        ))}
      </div>
      <fieldset style={{ border: 0, padding: 0 }}>
        <legend>
          <b>Styles</b> <Own k="templates" />
        </legend>
        <div className="row" style={{ gap: '0 22px' }}>
          {Object.keys(STYLES).map((s) => (
            <label key={s} className="check">
              <input
                type="checkbox"
                checked={f.templates.includes(s)}
                onChange={(e) => {
                  const next = Object.keys(STYLES).filter((x) =>
                    x === s ? e.target.checked : f.templates.includes(x),
                  );
                  if (next.length) set('templates', next);
                }}
              />
              {STYLES[s]}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="check">
        <input
          type="checkbox"
          checked={f.watermark}
          onChange={(e) => set('watermark', e.target.checked)}
        />
        <span>
          Show "Made with Quick Video" on reels <Own k="watermark" />
        </span>
      </label>
      <div className="row">
        <button className="btn main" disabled={busy}>
          Save features
        </button>
        {defaults && Object.keys(f).some((k) => !same(k)) ? (
          <button type="button" className="btn text" onClick={() => setF(defaults)}>
            Same as everyone
          </button>
        ) : null}
      </div>
    </form>
  );
}
