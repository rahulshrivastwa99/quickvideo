import { useEffect, useState } from 'react';
import { Image } from 'expo-image';
import { View } from 'react-native';
import { open, signIn } from '../lib/api';
import { ServerAddress } from '../lib/ServerAddress';
import { useApp } from '../lib/session';
import { C } from '../lib/theme';
import { Button, Field, Link, Page, T } from '../lib/ui';

export default function Login() {
  const { t, oops, signedInNow, lang, setLang } = useApp();
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [test, setTest] = useState('');
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState('');
  const [wait, setWait] = useState(0);
  useEffect(() => {
    if (!wait) return;
    const id = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const ask = async () => {
    if (!/^[6-9]\d{9}$/.test(phone)) return setBad(t('phoneBad'));
    setBad('');
    setBusy(true);
    try {
      const r = await open('POST', '/v1/auth/otp', { phone });
      setTest(r.devCode || '');
      setCode('');
      setSent(true);
      setWait(30);
    } catch (e) {
      if (e.code === 'code_just_sent') setSent(true);
      oops(e);
    } finally {
      setBusy(false);
    }
  };
  const enter = async (value = code) => {
    if (busy) return;
    setBusy(true);
    try {
      await signIn(phone, value);
      signedInNow();
    } catch (e) {
      setCode('');
      oops(e);
      setBusy(false);
    }
  };

  if (sent)
    return (
      <Page
        title={t('codeTitle')}
        sub={t('codeSub', { phone: `+91 ${phone}` })}
        footer={
          <Button
            title={t('next')}
            busy={busy}
            disabled={code.length < 6}
            onPress={() => enter()}
          />
        }
      >
        <Field
          label={t('codeTitle')}
          autoFocus
          value={code}
          onChangeText={(v) => {
            const d = v.replace(/\D/g, '').slice(0, 6);
            setCode(d);
            if (d.length === 6) enter(d);
          }}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          maxLength={6}
          inputStyle={{ fontSize: 32, letterSpacing: 10, textAlign: 'center' }}
        />
        {test ? (
          <View style={{ backgroundColor: C.soft, borderRadius: 14, padding: 12 }}>
            <T bold center>
              {t('testCode', { code: test })}
            </T>
          </View>
        ) : null}
        <Link
          title={wait ? t('codeWait', { n: wait }) : t('codeAgain')}
          disabled={wait > 0 || busy}
          onPress={ask}
        />
        <Link title={t('changePhone')} onPress={() => setSent(false)} />
      </Page>
    );
  return (
    <Page footer={<Button title={t('sendCode')} busy={busy} onPress={ask} />}>
      <View
        style={{
          backgroundColor: C.yellow,
          borderRadius: 28,
          height: 250,
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'flex-end',
        }}
      >
        <Image
          source={require('../../assets/hello.png')}
          style={{ width: 230, height: 236 }}
          contentFit="contain"
        />
      </View>
      <T big size={36} accessibilityRole="header">
        {t('hello')}
      </T>
      <T quiet size={19} style={{ marginTop: -10 }}>
        {t('helloSub')}
      </T>
      <Field
        label={t('phone')}
        prefix="+91"
        placeholder={t('phoneHint')}
        value={phone}
        error={bad}
        onChangeText={(v) =>
          setPhone(
            v
              .replace(/\D/g, '')
              .replace(/^(91|0)(?=\d{10}$)/, '')
              .slice(0, 10),
          )
        }
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        autoComplete="tel"
        onSubmitEditing={ask}
      />
      <Link
        title={lang === 'hi' ? 'English' : 'हिंदी'}
        onPress={() => setLang(lang === 'hi' ? 'en' : 'hi')}
      />
      <ServerAddress />
    </Page>
  );
}
