import { useEffect, useRef, useState } from 'react';
import { Clip } from './ui.jsx';

const TAGS = ['Make a new reel', 'Add photos', 'Pick a look', 'We put it together', 'Your reel is ready'];
const LOOKS = [
  ['bazaar', 'Bazaar'],
  ['saaf', 'Clean'],
  ['shringar', 'Festive'],
];
const WORK = ['Cutting the pauses', 'Adding captions', 'Adding price and design'];

const SCREENS = [
  () => (
    <>
      <small>Sharma Shoe House</small>
      <div className="p-hero">
        <h4>Make a new reel</h4>
        <p>Talk for 15 seconds. That is all.</p>
        <span className="p-btn">Start</span>
      </div>
      <h5>My reels</h5>
      <div className="p-two">
        <img src="./media/bazaar.jpg" alt="" />
        <img src="./media/shringar.jpg" alt="" />
      </div>
    </>
  ),
  () => (
    <>
      <small>Step 2 of 3</small>
      <h4>Add photos</h4>
      <p>We show them when you talk about them.</p>
      <div className="p-photos">
        {['street', 'top', 'heel'].map((n) => (
          <img key={n} src={`./media/${n}.webp`} alt="" />
        ))}
        <span>+</span>
      </div>
      <span className="p-btn">Next</span>
    </>
  ),
  () => (
    <>
      <small>Step 3 of 3</small>
      <h4>Pick a look</h4>
      <div className="p-looks">
        {LOOKS.map(([id, name], i) => (
          <div key={id} className={i ? '' : 'on'}>
            <img src={`./media/${id}.jpg`} alt="" />
            {name}
          </div>
        ))}
      </div>
      <div className="p-line">
        Music <i />
      </div>
      <span className="p-btn">Make my reel</span>
    </>
  ),
  () => (
    <>
      <small>Making your reel</small>
      <h4>Putting it together</h4>
      <img className="p-work" src="./media/raw.jpg" alt="" />
      <ul className="p-list">
        {WORK.map((w) => (
          <li key={w}>{w}</li>
        ))}
      </ul>
    </>
  ),
  () => <Clip className="p-full" src="./media/reel.mp4" poster="./media/reel.jpg" label="The finished sample reel" />,
];

/** The page stays still while scrolling walks through the app, one screen at a time. */
export function Demo() {
  const box = useRef(null);
  const [step, setStep] = useState(0);
  useEffect(() => {
    const move = () => {
      const r = box.current.getBoundingClientRect();
      const p = -r.top / (r.height - innerHeight);
      setStep(Math.max(0, Math.min(SCREENS.length - 1, Math.floor(p * SCREENS.length))));
    };
    move();
    addEventListener('scroll', move, { passive: true });
    addEventListener('resize', move);
    return () => {
      removeEventListener('scroll', move);
      removeEventListener('resize', move);
    };
  }, []);
  const Screen = SCREENS[step];
  return (
    <section ref={box} className="demo" aria-label="How the app works">
      <div className={`stage s${step}`}>
        <div className="rays" />
        {['bazaar', 'saaf', 'shringar', 'raw'].map((n, i) => (
          <img key={n} className={`float f${i}`} src={`./media/${n}.jpg`} alt="" />
        ))}
        <div className="phone">
          <div className="screen" key={step}>
            <Screen />
          </div>
        </div>
        <p className="tag" key={`t${step}`} aria-live="polite">
          {TAGS[step]}
        </p>
        <div className="dots" aria-hidden="true">
          {SCREENS.map((_, i) => (
            <i key={i} className={i === step ? 'on' : ''} />
          ))}
        </div>
      </div>
    </section>
  );
}
