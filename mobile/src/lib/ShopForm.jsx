import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from './api';
import { useApp, useMe } from './session';
import { Button, Field, Page } from './ui';

/** Used for the first shop, for editing, and for adding one more. */
export function ShopForm({ shop, title, sub, back, onDone, children }) {
  const { t, oops, show } = useApp();
  const me = useMe();
  const client = useQueryClient();
  const [name, setName] = useState(shop?.name || '');
  const [place, setPlace] = useState(shop?.place || '');
  const own = shop ? shop.whatsapp : me.data?.user.phone || '';
  const [whatsapp, setWhatsapp] = useState(own.replace('+91', ''));
  const [bad, setBad] = useState({});
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const wrong = {
      name: name.trim() ? '' : t('needName'),
      whatsapp: !whatsapp || /^[6-9]\d{9}$/.test(whatsapp) ? '' : t('phoneBad'),
    };
    setBad(wrong);
    if (wrong.name || wrong.whatsapp) return;
    setBusy(true);
    try {
      const body = { name, place, whatsapp };
      const saved = await api(
        shop ? 'PUT' : 'POST',
        shop ? `/v1/shops/${shop.id}` : '/v1/shops',
        body,
      );
      client.setQueryData(
        ['me'],
        (old) =>
          old && {
            ...old,
            shops: shop
              ? old.shops.map((x) => (x.id === saved.id ? saved : x))
              : [...old.shops, saved],
          },
      );
      if (shop) show('saved');
      onDone?.(saved);
    } catch (e) {
      oops(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Page
      title={title}
      sub={sub}
      back={back}
      footer={<Button title={shop ? t('save') : t('next')} busy={busy} onPress={save} />}
    >
      {children}
      <Field
        label={t('shopName')}
        placeholder={t('shopNameHint')}
        value={name}
        onChangeText={setName}
        maxLength={40}
        error={bad.name}
      />
      <Field
        label={t('place')}
        optional
        placeholder={t('placeHint')}
        value={place}
        onChangeText={setPlace}
        maxLength={60}
      />
      <Field
        label={t('whatsapp')}
        optional
        prefix="+91"
        value={whatsapp}
        onChangeText={(v) => setWhatsapp(v.replace(/\D/g, '').slice(-10))}
        keyboardType="phone-pad"
        error={bad.whatsapp}
      />
    </Page>
  );
}
