import { Redirect, router } from 'expo-router';
import { changeDraft, useDraft } from '../../lib/draft';
import { useApp, useMe } from '../../lib/session';
import { StylePick } from '../../lib/StylePick';
import { Button, Page, Switch } from '../../lib/ui';

export default function Style() {
  const { t } = useApp();
  const me = useMe();
  const d = useDraft();
  if (!d?.clip) return <Redirect href="/" />;
  const allowed = me.data?.features.templates || ['bazaar'];
  const template = allowed.includes(d.template) ? d.template : allowed[0];
  return (
    <Page
      back
      step={3}
      title={t('styleTitle')}
      sub={t('styleSub')}
      footer={
        <Button
          title={t('sendIt')}
          icon="arrow-up-circle"
          onPress={() => {
            changeDraft({ template });
            router.push('/new/send');
          }}
        />
      }
    >
      <StylePick
        value={template}
        allowed={allowed}
        onChange={(k) => changeDraft({ template: k })}
      />
      <Switch label={t('music')} value={d.music} onChange={(music) => changeDraft({ music })} />
    </Page>
  );
}
