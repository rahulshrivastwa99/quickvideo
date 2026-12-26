import { router, useLocalSearchParams } from 'expo-router';
import { ShopForm } from '../../lib/ShopForm';
import { useApp, useMe } from '../../lib/session';

export default function EditShop() {
  const { t } = useApp();
  const { id } = useLocalSearchParams();
  const me = useMe();
  const shop = me.data?.shops.find((s) => s.id === id);
  if (id !== 'new' && !shop) return null;
  return (
    <ShopForm
      key={id}
      shop={shop}
      title={shop ? t('editShop') : t('addShop')}
      back
      onDone={() => router.back()}
    />
  );
}
