import { EMAIL, INSTAGRAM, PACKS } from './config.js';

export const Packs = () => (
  <div className="packs">
    {PACKS.map((p) => (
      <article key={p.name} className={p.best ? 'best' : ''}>
        <h3>{p.name}</h3>
        <strong>{p.price ? `₹${p.price.toLocaleString('en-IN')}` : 'Free'}</strong>
        <p>{p.reels} {p.reels === 1 ? 'reel' : 'reels'}</p>
        <p className="tiny">{p.price ? `₹${Math.round(p.price / p.reels)} for each reel` : p.note}</p>
        <a className={`btn ${p.best ? 'dark' : 'line'}`} href="#page-app">{p.price ? 'Buy in the app' : 'Start free'}</a>
      </article>
    ))}
  </div>
);
const Page = ({ title, children }) => <section className="wrap page"><h1>{title}</h1>{children}</section>;

export const Credits = () => (
  <Page title="Credits">
    <p className="sub">1 credit makes 1 reel. You buy credits inside the app. These are launch prices and can change.</p>
    <Packs />
  </Page>
);
export const Refunds = () => (
  <Page title="Refund and cancellation">
    <h3>A reel failed</h3><p>The credit goes back to your account by itself. You do not need to ask.</p>
    <h3>A payment problem</h3><p>If money was taken and credits did not come, contact us with your phone number and payment time. We check it and add the credits or return the money.</p>
    <h3>Used credits</h3><p>A credit used for a finished reel is not returned.</p>
  </Page>
);
export const Privacy = () => (
  <Page title="Privacy">
    <h3>What we keep</h3><p>Your phone number, shop details, the videos and photos you add, and the reels we make.</p>
    <h3>Why</h3><p>To sign you in, make your reels and keep your credits right. Speech and text may go to outside services that turn speech into words and plan the reel. Payments are handled by a payment company.</p>
    <h3>Deleting</h3><p>You can delete a reel or your whole account inside the app.</p>
  </Page>
);
export const Terms = () => (
  <Page title="Terms">
    <h3>Your content</h3><p>Your videos, photos and reels are yours. Add only what you are allowed to use.</p>
    <h3>Your words</h3><p>You check the product and price before a reel is made. You are responsible for what your reel says.</p>
    <h3>Fair use</h3><p>Do not use Quick Video for false claims, illegal goods or to copy another person or shop.</p>
  </Page>
);
export const Contact = () => (
  <Page title="Contact">
    {EMAIL && <p><a href={`mailto:${EMAIL}`}>{EMAIL}</a></p>}
    {INSTAGRAM && <p><a href={`https://instagram.com/${INSTAGRAM}`}>@{INSTAGRAM}</a></p>}
    {!EMAIL && !INSTAGRAM && <p>Our contact details will be here soon.</p>}
  </Page>
);
