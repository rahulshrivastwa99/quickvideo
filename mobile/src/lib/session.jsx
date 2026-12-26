// Who is signed in, which language, and small app-wide things such as messages and questions.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, hasSession, loadServer, signOut as endSession, whenSignedOut } from './api';
import { dropDraft, loadDraft } from './draft';
import { say } from './words';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);
export const useMe = () => {
  const { signedIn } = useApp();
  return useQuery({ queryKey: ['me'], queryFn: () => api('GET', '/v1/me'), enabled: signedIn });
};

export function AppProvider({ children, onReady }) {
  const client = useQueryClient();
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [lang, setLangState] = useState('hi');
  const [toast, setToast] = useState(null);
  const [question, setQuestion] = useState(null);
  const t = useCallback((key, vars) => say(lang, key, vars), [lang]);
  const tRef = useRef(t);
  tRef.current = t;

  const show = useCallback((key, kind = 'info') => {
    setToast({ text: tRef.current(key), kind, at: Date.now() });
  }, []);
  /** Turns any error into a friendly sentence. */
  const oops = useCallback(
    (e) => {
      const key = `e_${e?.code}`;
      show(say('hi', key) === key ? 'e_server' : key, 'bad');
    },
    [show],
  );
  const ask = useCallback((q) => new Promise((resolve) => setQuestion({ ...q, resolve })), []);
  const forget = useCallback(async () => {
    setSignedIn(false);
    client.clear();
    await dropDraft();
    await AsyncStorage.removeItem('cache-v1').catch(() => {});
  }, [client]);

  useEffect(() => {
    whenSignedOut((code) => {
      forget();
      if (code === 'account_paused') show('e_account_paused', 'bad');
    });
    (async () => {
      const [saved, session] = await Promise.all([
        AsyncStorage.getItem('lang').catch(() => null),
        hasSession(),
        loadServer().catch(() => {}),
        loadDraft(),
      ]);
      const phoneLang = getLocales()[0]?.languageCode;
      setLangState(saved || (phoneLang === 'en' ? 'en' : 'hi'));
      setSignedIn(session);
      setReady(true);
      onReady?.();
    })();
  }, [forget, show, onReady]);

  const value = useMemo(
    () => ({
      ready,
      signedIn,
      lang,
      t,
      show,
      oops,
      ask,
      toast,
      question,
      closeToast: () => setToast(null),
      answer: (yes) => {
        question?.resolve(yes);
        setQuestion(null);
      },
      signedInNow: () => setSignedIn(true),
      signOut: async () => {
        await endSession();
        await forget();
      },
      forget,
      setLang: (l) => {
        setLangState(l);
        AsyncStorage.setItem('lang', l).catch(() => {});
        if (signedIn) api('PATCH', '/v1/me', { lang: l }).catch(() => {});
      },
    }),
    [ready, signedIn, lang, t, show, oops, ask, toast, question, forget],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
