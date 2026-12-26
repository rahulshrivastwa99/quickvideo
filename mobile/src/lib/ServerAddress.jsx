import { useState } from 'react';
import { View } from 'react-native';
import { canChangeServer, getServer, setServer } from './api';
import { useApp } from './session';
import { Button, Field, Link } from './ui';

/** Test builds only: lets a real phone find a server running on a computer nearby. */
export function ServerAddress() {
  const { t, show } = useApp();
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState(getServer());
  const [bad, setBad] = useState('');
  if (!canChangeServer) return null;
  if (!open) return <Link title={t('server')} onPress={() => setOpen(true)} />;
  return (
    <View style={{ gap: 10 }}>
      <Field
        label={t('server')}
        value={url}
        onChangeText={setUrl}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        error={bad}
      />
      <Button
        title={t('save')}
        kind="plain"
        onPress={async () => {
          if (!/^https?:\/\/[\w.-]+(:\d+)?\/*$/.test(url.trim())) return setBad(t('serverBad'));
          setBad('');
          await setServer(url);
          show('saved');
          setOpen(false);
        }}
      />
    </View>
  );
}
