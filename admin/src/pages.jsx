import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from './api';
import { Ask, FeatureForm, Load, Pages, State, phone, useAct, useLoad, when } from './ui';

export function Overview() {
  const q = useLoad('/overview', { refetchInterval: 15000 });
  return (
    <>
      <h1>Today</h1>
      <Load q={q}>
        {(d) => {
          const tries = d.readyWeek + d.failedWeek;
          const top = Math.max(1, ...d.days.map((x) => x.reels));
          return (
            <>
              <div className="nums">
                <div>
                  <strong>{d.customers}</strong>customers, {d.newCustomers} new this week
                </div>
                <div>
                  <strong>{d.readyToday}</strong>reels ready in the last 24 hours
                </div>
                <div>
                  <strong>
                    {tries ? `${Math.round((d.readyWeek / tries) * 100)}%` : 'None yet'}
                  </strong>
                  {tries ? `of ${tries} reels worked this week` : 'reels this week'}
                </div>
                <div>
                  <strong>{d.renderSeconds ? `${d.renderSeconds} s` : 'None yet'}</strong>average
                  time to make a reel
                </div>
                <div>
                  <strong>{d.queue ? d.queue.waiting + d.queue.working : 'Offline'}</strong>
                  {d.queue ? `in line, ${d.queue.working} being made` : 'the queue does not answer'}
                </div>
                <div>
                  <strong>₹{d.salesMonth.toLocaleString('en-IN')}</strong>sold in 30 days
                </div>
              </div>
              <section className="box">
                <h2>Reels made, last 14 days</h2>
                <div
                  className="bars"
                  role="img"
                  aria-label={d.days.map((x) => `${x.day}: ${x.reels}`).join(', ')}
                >
                  {d.days.map((x) => (
                    <div key={x.day}>
                      {x.reels || ''}
                      <i style={{ height: `${(x.reels / top) * 100}%` }} />
                      {Number(x.day.slice(8))}
                    </div>
                  ))}
                </div>
              </section>
              <section className="box">
                <h2>Services</h2>
                <p className="quiet">
                  "mock", "script", "rules" and "local" are the free test choices. Real ones are set
                  in the server's .env file.
                </p>
                <div className="row" style={{ marginTop: 10 }}>
                  {Object.entries(d.services).map(([k, v]) => (
                    <span key={k} className="tag">
                      {k}: {v}
                    </span>
                  ))}
                </div>
              </section>
            </>
          );
        }}
      </Load>
    </>
  );
}

export function Customers({ go }) {
  const [text, setText] = useState('');
  const [f, setF] = useState({ q: '', status: '', page: 1 });
  const [adding, setAdding] = useState(false);
  const [number, setNumber] = useState('');
  const [busy, act] = useAct();
  useEffect(() => {
    const id = setTimeout(() => setF((x) => (x.q === text ? x : { ...x, q: text, page: 1 })), 300);
    return () => clearTimeout(id);
  }, [text]);
  const q = useLoad(`/customers?${new URLSearchParams(f)}`, { placeholderData: (x) => x });
  return (
    <>
      <div className="head">
        <h1>Customers</h1>
        <button className="btn main" onClick={() => setAdding(true)}>
          Add customer
        </button>
      </div>
      <div className="pair">
        <label>
          Search
          <input
            type="search"
            value={text}
            placeholder="Phone or shop name"
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <label>
          Show
          <select
            value={f.status}
            onChange={(e) => setF({ ...f, status: e.target.value, page: 1 })}
          >
            <option value="">Everyone</option>
            <option value="active">Active</option>
            <option value="suspended">Paused</option>
          </select>
        </label>
      </div>
      <Load q={q}>
        {(d) =>
          d.customers.length ? (
            <div className="table">
              <table>
                <thead>
                  <tr>
                    <th>Shop</th>
                    <th>Phone</th>
                    <th className="n">Reels</th>
                    <th className="n">Credits</th>
                    <th className="hide">Last seen</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {d.customers.map((c) => (
                    <tr key={c.id} className="go" onClick={() => go(`customers/${c.id}`)}>
                      <td>
                        <a href={`#customers/${c.id}`}>
                          <b>{c.shop || 'No shop yet'}</b>
                        </a>
                      </td>
                      <td>{phone(c.phone)}</td>
                      <td className="n">{c.reels}</td>
                      <td className="n">{c.credits}</td>
                      <td className="hide">{when(c.lastSeenAt)}</td>
                      <td>
                        {c.status === 'suspended' ? <span className="tag no">Paused</span> : null}{' '}
                        {c.custom ? <span className="tag key">Own features</span> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="note">No customer matches.</p>
          )
        }
      </Load>
      <Pages
        page={f.page}
        total={q.data?.total || 0}
        size={q.data?.pageSize || 25}
        go={(page) => setF({ ...f, page })}
      />
      {adding ? (
        <Ask
          title="Add customer"
          yes="Add"
          onNo={() => setAdding(false)}
          onYes={async () => {
            const r =
              !busy && (await act(() => api('POST', '/customers', { phone: number }), 'Added'));
            if (r) go(`customers/${r.id}`);
          }}
        >
          <label>
            Mobile number
            <input
              type="tel"
              required
              autoFocus
              value={number}
              onChange={(e) => setNumber(e.target.value)}
              placeholder="98765 43210"
            />
          </label>
          <p className="quiet">
            They sign in with this number. This works even when sign-up is closed.
          </p>
        </Ask>
      ) : null}
    </>
  );
}

const REASON = {
  welcome: 'Welcome gift',
  reel: 'Made a reel',
  refund: 'Given back',
  bought: 'Bought',
  admin: 'From admin',
};
export function Customer({ id, go }) {
  const path = `/customers/${id}`;
  const q = useLoad(path);
  const client = useQueryClient();
  const [busy, act] = useAct();
  const [pause, setPause] = useState(false);
  const [give, setGive] = useState({ amount: 5, note: '', key: crypto.randomUUID() });
  const fresh = () =>
    Promise.all([
      q.refetch(),
      client.invalidateQueries({
        predicate: (x) => String(x.queryKey[0]).startsWith('/customers?'),
      }),
    ]);
  const save = (body, done) =>
    act(async () => {
      await api('PATCH', path, body);
      await fresh();
    }, done);
  return (
    <>
      <div>
        <button className="btn text" onClick={() => go('customers')}>
          All customers
        </button>
      </div>
      <Load q={q}>
        {(c) => (
          <>
            <div className="head">
              <h1>{c.shops[0]?.name || 'No shop yet'}</h1>
              {c.status === 'suspended' ? <span className="tag no">Paused</span> : null}
              <button
                className={`btn ${c.status === 'active' ? 'bad' : 'main'}`}
                disabled={busy}
                onClick={() =>
                  c.status === 'active'
                    ? setPause(true)
                    : save({ status: 'active' }, 'Active again')
                }
              >
                {c.status === 'active' ? 'Pause account' : 'Make active'}
              </button>
            </div>
            <p>
              {phone(c.phone)}. Joined {when(c.createdAt)}. Last seen {when(c.lastSeenAt)}.
              {c.shops.map((s) => (s.place ? ` ${s.name}, ${s.place}.` : ''))}
            </p>
            <div className="cols">
              <section className="box">
                <h2>Features</h2>
                <p className="quiet" style={{ marginBottom: 12 }}>
                  What you change here is only for this customer.
                </p>
                <FeatureForm
                  key={JSON.stringify(c.custom)}
                  value={c.custom}
                  defaults={c.defaults}
                  busy={busy}
                  onSave={(features) => save({ features })}
                />
              </section>
              <div className="form">
                <section className="box">
                  <h2>{c.credits} credits</h2>
                  <form
                    className="form"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const ok = await act(async () => {
                        await api('POST', `${path}/credits`, {
                          ...give,
                          amount: Number(give.amount),
                        });
                        await fresh();
                      }, 'Credits changed');
                      if (ok) setGive({ amount: 5, note: '', key: crypto.randomUUID() });
                    }}
                  >
                    <div className="pair">
                      <label>
                        Add or take away
                        <input
                          type="number"
                          required
                          min={-1000}
                          max={1000}
                          value={give.amount}
                          onChange={(e) => setGive({ ...give, amount: e.target.value })}
                        />
                      </label>
                      <label>
                        Reason <small>(only you see this)</small>
                        <input
                          value={give.note}
                          maxLength={200}
                          onChange={(e) => setGive({ ...give, note: e.target.value })}
                          placeholder="Paid by UPI"
                        />
                      </label>
                    </div>
                    <div>
                      <button className="btn main" disabled={busy || !Number(give.amount)}>
                        {Number(give.amount) < 0 ? 'Take credits' : 'Give credits'}
                      </button>
                    </div>
                  </form>
                  <table style={{ marginTop: 10 }}>
                    <tbody>
                      {c.entries.slice(0, 8).map((e) => (
                        <tr key={e.id}>
                          <td>
                            {REASON[e.reason]}
                            {e.note ? `: ${e.note}` : ''}
                          </td>
                          <td className="quiet">{when(e.createdAt)}</td>
                          <td className="n">
                            <b>{e.amount > 0 ? `+${e.amount}` : e.amount}</b>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
                <Note key={c.note} note={c.note} busy={busy} onSave={(note) => save({ note })} />
              </div>
            </div>
            <section>
              <h2>Latest reels</h2>
              {c.reels.length ? (
                <div className="table">
                  <table>
                    <tbody>
                      {c.reels.map((r) => (
                        <tr key={r.id}>
                          <td>
                            <b>{r.product || 'Reel'}</b>
                          </td>
                          <td>
                            <State s={r.status} /> {r.errorCode}
                          </td>
                          <td className="hide">{r.template}</td>
                          <td className="n">{when(r.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="quiet">No reels yet.</p>
              )}
            </section>
            {pause ? (
              <Ask
                title="Pause this account?"
                yes="Pause account"
                danger
                onNo={() => setPause(false)}
                onYes={async () => {
                  await save({ status: 'suspended' }, 'Account paused');
                  setPause(false);
                }}
              >
                <p>
                  They are signed out right away and cannot sign in. Reels and credits stay as they
                  are, and you can undo this.
                </p>
              </Ask>
            ) : null}
          </>
        )}
      </Load>
    </>
  );
}
function Note({ note, onSave, busy }) {
  const [text, setText] = useState(note);
  return (
    <form
      className="box form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(text);
      }}
    >
      <label>
        Private note
        <textarea rows={3} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <div>
        <button className="btn" disabled={busy || text === note}>
          Save note
        </button>
      </div>
    </form>
  );
}

export function Pricing() {
  const q = useLoad('/packs');
  const [edit, setEdit] = useState(null);
  const [busy, act] = useAct();
  const set = (k) => (e) =>
    setEdit({
      ...edit,
      [k]:
        e.target.type === 'checkbox'
          ? e.target.checked
          : e.target.type === 'number'
            ? Number(e.target.value)
            : e.target.value,
    });
  return (
    <>
      <div className="head">
        <h1>Pricing</h1>
        <button
          className="btn main"
          onClick={() =>
            setEdit({
              nameHi: '',
              nameEn: '',
              credits: 10,
              priceInr: 999,
              active: true,
              position: (q.data?.packs.length || 0) + 1,
            })
          }
        >
          Add pack
        </button>
      </div>
      <p>One credit makes one reel. Changes show in the app at once.</p>
      <Load q={q}>
        {(d) => (
          <div className="table">
            <table>
              <thead>
                <tr>
                  <th>Pack</th>
                  <th className="n">Credits</th>
                  <th className="n">Price</th>
                  <th className="n hide">Per reel</th>
                  <th />
                  <th />
                </tr>
              </thead>
              <tbody>
                {d.packs.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <b>{p.nameEn}</b> <span className="quiet">{p.nameHi}</span>
                    </td>
                    <td className="n">{p.credits}</td>
                    <td className="n">₹{p.priceInr.toLocaleString('en-IN')}</td>
                    <td className="n hide">₹{Math.round(p.priceInr / p.credits)}</td>
                    <td>
                      {p.active ? (
                        <span className="tag ok">On sale</span>
                      ) : (
                        <span className="tag">Hidden</span>
                      )}
                    </td>
                    <td className="n">
                      <button className="btn" onClick={() => setEdit(p)}>
                        Change
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Load>
      {edit ? (
        <Ask
          title={edit.id ? 'Change pack' : 'Add pack'}
          yes="Save"
          onNo={() => setEdit(null)}
          onYes={async () => {
            const { id, ...body } = edit;
            const ok =
              !busy &&
              (await act(async () => {
                await api(id ? 'PUT' : 'POST', id ? `/packs/${id}` : '/packs', body);
                await q.refetch();
              }));
            if (ok) setEdit(null);
          }}
        >
          <div className="pair">
            <label>
              Name in Hindi
              <input required maxLength={40} value={edit.nameHi} onChange={set('nameHi')} />
            </label>
            <label>
              Name in English
              <input required maxLength={40} value={edit.nameEn} onChange={set('nameEn')} />
            </label>
            <label>
              Credits
              <input
                type="number"
                required
                min={1}
                max={10000}
                value={edit.credits}
                onChange={set('credits')}
              />
            </label>
            <label>
              Price in rupees
              <input
                type="number"
                required
                min={0}
                max={1000000}
                value={edit.priceInr}
                onChange={set('priceInr')}
              />
            </label>
            <label>
              Place in the list
              <input
                type="number"
                required
                min={0}
                max={1000}
                value={edit.position}
                onChange={set('position')}
              />
            </label>
          </div>
          <label className="check">
            <input type="checkbox" checked={edit.active} onChange={set('active')} />
            Show in the app
          </label>
        </Ask>
      ) : null}
    </>
  );
}

export function Reels({ go }) {
  const [f, setF] = useState({ status: '', page: 1 });
  const q = useLoad(`/reels?${new URLSearchParams(f)}`, {
    placeholderData: (x) => x,
    refetchInterval: 10000,
  });
  const [busy, act] = useAct();
  return (
    <>
      <h1>Reels</h1>
      <div className="row">
        {[
          ['', 'All'],
          ['working', 'Being made'],
          ['failed', 'Failed'],
          ['ready', 'Ready'],
        ].map(([k, name]) => (
          <button
            key={k}
            className={`btn ${f.status === k ? 'main' : ''}`}
            aria-pressed={f.status === k}
            onClick={() => setF({ status: k, page: 1 })}
          >
            {name}
          </button>
        ))}
      </div>
      <Load q={q}>
        {(d) =>
          d.reels.length ? (
            <div className="table">
              <table>
                <tbody>
                  {d.reels.map((r) => (
                    <tr key={r.id}>
                      <td style={{ width: 66 }}>
                        {r.thumbUrl ? (
                          <img
                            src={r.thumbUrl}
                            alt=""
                            width="50"
                            height="89"
                            style={{ borderRadius: 8, objectFit: 'cover', display: 'block' }}
                          />
                        ) : null}
                      </td>
                      <td>
                        <a
                          href={`#customers/${r.userId}`}
                          onClick={() => go(`customers/${r.userId}`)}
                        >
                          <b>{r.shop}</b>
                        </a>
                        <div className="quiet">{phone(r.phone)}</div>
                      </td>
                      <td>
                        <State s={r.status} />
                        {r.status === 'failed' ? (
                          <div
                            className="quiet"
                            style={{ maxWidth: 340, overflowWrap: 'anywhere' }}
                          >
                            {(r.error || r.errorCode || '').slice(0, 160)}
                          </div>
                        ) : null}
                      </td>
                      <td className="hide">{when(r.createdAt)}</td>
                      <td className="n">
                        {r.videoUrl ? (
                          <a
                            className="btn"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              textDecoration: 'none',
                            }}
                            href={r.videoUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Watch
                          </a>
                        ) : r.status === 'failed' ? (
                          <button
                            className="btn"
                            disabled={busy}
                            onClick={() =>
                              act(async () => {
                                await api('POST', `/reels/${r.id}/retry`, {});
                                await q.refetch();
                              }, 'Trying again')
                            }
                          >
                            Try again
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="note">Nothing here.</p>
          )
        }
      </Load>
      <Pages
        page={f.page}
        total={q.data?.total || 0}
        size={q.data?.pageSize || 25}
        go={(page) => setF({ ...f, page })}
      />
    </>
  );
}

const DID = {
  login: 'Signed in',
  login_failed: 'Failed sign-in',
  customer_added: 'Added a customer',
  customer_changed: 'Changed a customer',
  credits: 'Changed credits',
  pack_added: 'Added a pack',
  pack_changed: 'Changed a pack',
  settings: 'Changed settings',
  reel_retry: 'Tried a reel again',
};
export function Settings() {
  const q = useLoad('/settings');
  const log = useLoad('/audit', { staleTime: 0 });
  const [busy, act] = useAct();
  const save = (body) =>
    act(async () => {
      await api('PUT', '/settings', body);
      await Promise.all([q.refetch(), log.refetch()]);
    });
  return (
    <>
      <h1>Settings</h1>
      <Load q={q}>
        {(d) => (
          <div className="cols">
            <section className="box">
              <h2>Features for everyone</h2>
              <p className="quiet" style={{ marginBottom: 12 }}>
                Customers with their own features keep them.
              </p>
              <FeatureForm
                key={JSON.stringify(d.features)}
                value={d.features}
                busy={busy}
                onSave={(features) => save({ ...d, features })}
              />
            </section>
            <SignupForm
              key={JSON.stringify(d.signup)}
              value={d.signup}
              busy={busy}
              onSave={(signup) => save({ ...d, signup })}
            />
          </div>
        )}
      </Load>
      <section>
        <h2>What was done here</h2>
        <Load q={log}>
          {(d) => (
            <div className="table">
              <table>
                <tbody>
                  {d.entries.slice(0, 40).map((e) => (
                    <tr key={e.id}>
                      <td>
                        <b>{DID[e.action] || e.action}</b>
                      </td>
                      <td className="quiet" style={{ overflowWrap: 'anywhere' }}>
                        {e.action.startsWith('login')
                          ? `from ${e.target}`
                          : Object.entries(e.detail)
                              .map(
                                ([k, v]) =>
                                  `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`,
                              )
                              .join(', ')
                              .slice(0, 140)}
                      </td>
                      <td className="n">{when(e.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Load>
      </section>
    </>
  );
}
function SignupForm({ value, onSave, busy }) {
  const [v, setV] = useState(value);
  return (
    <form
      className="box form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ ...v, freeCredits: Number(v.freeCredits) });
      }}
    >
      <h2>New customers</h2>
      <label className="check">
        <input
          type="checkbox"
          checked={v.open}
          onChange={(e) => setV({ ...v, open: e.target.checked })}
        />
        Anyone can sign up
      </label>
      <label>
        Free credits at the start
        <input
          type="number"
          required
          min={0}
          max={100}
          value={v.freeCredits}
          onChange={(e) => setV({ ...v, freeCredits: e.target.value })}
        />
      </label>
      <div>
        <button className="btn main" disabled={busy}>
          Save
        </button>
      </div>
    </form>
  );
}
