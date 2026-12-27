import { useEffect, useRef } from 'react';
import { EMAIL, INSTAGRAM } from './config.js';

export const Logo = () => (
  <a className="logo" href="#/">
    <img src="./icon.png" alt="" width="34" height="34" />
    Quick Video
  </a>
);
export const Nav = () => (
  <header className="nav">
    <Logo />
    <a className="btn small" href="#/app">
      Sign in
    </a>
  </header>
);
export const Buttons = ({ first = 'Make your video' }) => (
  <div className="row">
    <a className="btn dark" href="#/app">
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M3 1.5v13l11-6.5z" fill="#FFC21A" />
      </svg>
      {first}
    </a>
    <a className="btn line" href="#/credits">
      Buy credits
    </a>
  </div>
);

/** Plays only while it can be seen, and stays still for people who ask for less motion. */
export function Clip({ src, poster, label, videoRef, ...rest }) {
  const own = useRef(null);
  const ref = videoRef || own;
  useEffect(() => {
    const v = ref.current;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const o = new IntersectionObserver(([e]) =>
      e.isIntersecting ? v.play().catch(() => {}) : v.pause(),
    );
    o.observe(v);
    return () => o.disconnect();
  }, [ref]);
  return (
    <video
      ref={ref}
      src={src}
      poster={poster}
      aria-label={label}
      muted
      loop
      playsInline
      preload="metadata"
      {...rest}
    />
  );
}

export const Footer = () => (
  <footer>
    <div className="wrap foot">
      <div>
        <Logo />
        <a className="btn yellow" href="#/app">
          Get the Android app
        </a>
      </div>
      <nav aria-label="Footer">
        <a href="#/app">Get the app</a>
        <a href="#/credits">Credits</a>
        <a href="#/privacy">Privacy</a>
        <a href="#/terms">Terms</a>
        <a href="#/refunds">Refund and cancellation</a>
        <a href="#/contact">Contact</a>
      </nav>
      {(EMAIL || INSTAGRAM) && (
        <div>
          <b>Say hello</b>
          {EMAIL && <a href={`mailto:${EMAIL}`}>{EMAIL}</a>}
          {INSTAGRAM && <a href={`https://instagram.com/${INSTAGRAM}`}>@{INSTAGRAM}</a>}
        </div>
      )}
    </div>
    <p className="wrap tiny">© Quick Video. The shop, shoe and prices in the reels are samples.</p>
  </footer>
);
