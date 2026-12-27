import '@fontsource/baloo-2/500.css';
import '@fontsource/baloo-2/700.css';
import '@fontsource/baloo-2/800.css';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Demo } from './Demo.jsx';
import { Home } from './Home.jsx';
import { SignIn } from './SignIn.jsx';
import { Credits, Contact, Privacy, Refunds, Terms } from './Info.jsx';
import { Footer, Nav } from './ui.jsx';
import './style.css';

const PAGES = {
  app: SignIn,
  credits: Credits,
  privacy: Privacy,
  terms: Terms,
  refunds: Refunds,
  contact: Contact,
};
// Pages are "#page-name"; any other "#name" is a jump inside the home page.
const read = () => (location.hash.startsWith('#page-') ? location.hash.slice(6) : '');

function App() {
  const [path, setPath] = useState(read);
  useEffect(() => {
    const go = () => setPath(read());
    addEventListener('hashchange', go);
    return () => removeEventListener('hashchange', go);
  }, []);
  useEffect(() => {
    const jump = !path && document.getElementById(location.hash.slice(1));
    if (jump) jump.scrollIntoView();
    else scrollTo({ top: 0, behavior: 'instant' });
  }, [path]);
  const Inner = PAGES[path];
  return (
    <>
      <Nav />
      <main>{Inner ? <Inner /> : <Home demo={<Demo />} />}</main>
      <Footer />
    </>
  );
}
createRoot(document.getElementById('root')).render(<App />);
