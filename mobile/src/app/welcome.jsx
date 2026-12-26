import { ShopForm } from '../lib/ShopForm';
import { useApp } from '../lib/session';

export default function Welcome() {
  const { t } = useApp();
  return <ShopForm title={t('shopTitle')} sub={t('shopSub')} />;
}
