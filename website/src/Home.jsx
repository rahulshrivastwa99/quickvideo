import { useEffect, useRef, useState } from 'react';
import { Packs } from './Info.jsx';
import { Buttons, Clip } from './ui.jsx';

const FEATURES = [
  ['Cuts the pauses', 'Long gaps go away, so you sound sharp.', <div className="wave">{Array.from({ length: 15 }, (_, i) => <i key={i} style={{ '--i': i }} />)}</div>],
  ['Fits the phone screen', 'Tall video, with your product in the middle.', <div className="tall"><img src="./media/raw.jpg" alt="" /></div>],
  ['Captions on every word', 'Big words that people can read without sound.', <b className="cap">Price only <mark>₹999</mark></b>],
  ['Your price, big and clear', 'We hear the price and put it on the screen.', <b className="price">₹999</b>],
  ['Photos at the right time', 'Talk about a colour, and its photo comes up.', <div className="pics">{['street', 'top', 'heel'].map((n) => <img key={n} src={`./media/${n}.webp`} alt="" />)}</div>],
  ['Your shop at the end', 'Shop name, place and WhatsApp number.', <div className="end"><b>Your shop</b><span>WhatsApp 98XXX XXXXX</span></div>],
  ['Music and clean sound', 'Music goes low when you speak. You can turn it off.', <div className="wave slow">{Array.from({ length: 9 }, (_, i) => <i key={i} style={{ '--i': i }} />)}</div>],
  ['Ready to share', 'Save it, or send it to WhatsApp and Instagram.', <div className="share"><span>Share</span><span>Save</span></div>],
];
const POSTERS = [
  ['Clothes', 'New suits', 'just in', 'p-red'],
  ['Jewellery', 'Festive', 'collection', 'p-black'],
  ['Sweets', 'Fresh', 'every day', 'p-yellow'],
  ['Mobile shop', 'New phones', 'are here', 'p-white'],
];
const FAQ = [
  ['What do I need to do?', 'Talk about your product for about 15 seconds and add a few photos. We do the editing.'],
  ['Which language can I speak?', 'Hindi, English, or both together. The app opens in English and you can change it to Hindi.'],
  ['Do I need a good camera?', 'No. Your phone is enough. Stand in good light and speak clearly.'],
  ['Can I fix the price or name?', 'Yes. We show you what we heard. You check it first, and only then is a credit used.'],
  ['What if a reel fails?', 'Your credit comes back by itself.'],
  ['Where do I buy credits?', 'Inside the app. One credit makes one reel.'],
  ['Can I turn off the music?', 'Yes, with one tap before you make the reel.'],
];

function Compare() {
  const [at, setAt] = useState(50);
  const raw = useRef(null);
  const reel = useRef(null);
  useEffect(() => {
    // Keeps both videos on the same moment.
    const id = setInterval(() => {
      const [a, b] = [raw.current, reel.current];
      if (a && b && Math.abs(a.currentTime - b.currentTime) > 0.3) a.currentTime = Math.min(b.currentTime, 15.4);
    }, 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="compare" style={{ '--at': `${at}%` }}>
      <Clip videoRef={reel} src="./media/reel.mp4" poster="./media/reel.jpg" label="The finished reel" />
      <Clip videoRef={raw} className="raw" src="./media/raw.mp4" poster="./media/raw.jpg" label="The plain clip" />
      <span className="lab left">Plain clip</span>
      <span className="lab right">Quick Video reel</span>
      <div className="bar"><i>↔</i></div>
      <input type="range" min="0" max="100" value={at} onChange={(e) => setAt(+e.target.value)} aria-label="Compare the plain clip with the finished reel" />
    </div>
  );
}

export const Home = ({ demo }) => (
  <>
    <section className="hero" id="home">
      <h1>
        You talk.<br />
        Your reel is <mark>ready</mark>.
      </h1>
      <p>
        15 seconds about your product. A few photos.{' '}<br />
        A finished reel for your shop.
      </p>
      <Buttons />
      <p className="tiny">
        First reel free · <a href="#after-demo">Skip the demo</a>
      </p>
    </section>
    {demo}
    <section id="after-demo" className="wrap">
      <h2>You do the talking.<br />We do the editing.</h2>
      <div className="grid">
        {FEATURES.map(([name, text, art]) => (
          <article key={name}>
            <div className="art" aria-hidden="true">{art}</div>
            <h3>{name}</h3>
            <p>{text}</p>
          </article>
        ))}
      </div>
    </section>
    <section className="sand">
      <div className="wrap">
        <h2>A reel for every shop.</h2>
        <p className="sub">Sample designs. Your reel uses your own video, photos and price.</p>
        <div className="reels" tabIndex="0" role="region" aria-label="Sample reels">
          <figure><Clip src="./media/reel.mp4" poster="./media/reel.jpg" label="Sample shoe shop reel" /><figcaption>Shoes</figcaption></figure>
          {POSTERS.map(([trade, a, b, c]) => (
            <figure key={trade} className={`poster ${c}`}><b>{a}<br /><em>{b}</em></b><figcaption>{trade}</figcaption></figure>
          ))}
          {[['bazaar', 'Bazaar look'], ['saaf', 'Clean look'], ['shringar', 'Festive look']].map(([id, n]) => (
            <figure key={id}><img src={`./media/${id}.jpg`} alt={`${n} sample`} /><figcaption>{n}</figcaption></figure>
          ))}
        </div>
      </div>
    </section>
    <section className="wrap split">
      <div>
        <h2>Same shoe.<br />A whole new reel.</h2>
        <p className="sub">Left is the plain phone clip. Right is what you get back. Drag the line to see.</p>
      </div>
      <Compare />
    </section>
    <section className="sand" id="credits">
      <div className="wrap">
        <h2>1 credit makes 1 reel.</h2>
        <Packs />
        <p className="sub">If a reel fails, the credit comes back by itself. <a href="#page-refunds">Refund policy</a></p>
      </div>
    </section>
    <section className="wrap faq">
      <h2>Good to know</h2>
      {FAQ.map(([a, b], i) => (
        <details key={a} open={i === 0}><summary>{a}</summary><p>{b}</p></details>
      ))}
    </section>
    <section className="last">
      <h2>Your shop.<br />Your words.<br /><mark>Your reel.</mark></h2>
      <p>First reel free. No editing to learn.</p>
      <Buttons first="Get the Android app" />
    </section>
  </>
);
