import { router } from 'expo-router';
import { getDraft, startDraft } from './draft';
import { useApp, useMe } from './session';

/** Starts a reel. An unfinished one is never thrown away without asking. */
export function useNewReel() {
  const { t, ask } = useApp();
  const shop = useMe().data?.shops[0];
  if (!shop) return null;
  return async (template) => {
    const d = getDraft();
    if (d?.clip || d?.product) {
      const yes = await ask({
        title: t('draftLoseAsk'),
        sub: t('draftLoseSub'),
        yes: t('draftLoseYes'),
        danger: true,
      });
      if (!yes) return;
    }
    startDraft(shop.id, template);
    router.push('/new');
  };
}
