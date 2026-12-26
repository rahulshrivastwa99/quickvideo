// @ts-check
import { config } from '../config.js';
import { one, q } from '../db.js';

const TEXT = {
  hi: {
    ready: ['रील तैयार है! 🎉', 'खोलिए और शेयर कीजिए।'],
    check: ['एक नज़र डाल दीजिए', 'दाम और नाम देख लीजिए, फिर रील बनेगी।'],
    failed: ['रील नहीं बन पाई', 'क्रेडिट वापस आ गया है। एक बार फिर कोशिश कीजिए।'],
  },
  en: {
    ready: ['Your reel is ready! 🎉', 'Open it and share.'],
    check: ['Take a quick look', 'Check the price and name, then we make the reel.'],
    failed: ['The reel did not work out', 'Your credit is back. Please try once more.'],
  },
};

export async function pushTo(userId, kind, reelId) {
  if (config.PUSH_PROVIDER === 'off') return;
  const user = await one('select lang from users where id = $1', [userId]);
  const devices = await q('select id, token from devices where user_id = $1', [userId]);
  if (!user || !devices.length) return;
  const [title, body] = TEXT[user.lang][kind];
  const r = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(config.EXPO_ACCESS_TOKEN && { authorization: `Bearer ${config.EXPO_ACCESS_TOKEN}` }),
    },
    // Only an id travels in the message. The app asks the server for everything else after sign-in.
    body: JSON.stringify(
      devices.map((d) => ({ to: d.token, title, body, channelId: 'reels', data: { reelId } })),
    ),
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw new Error(`push failed (${r.status})`);
  const tickets = (await r.json()).data || [];
  const gone = devices.filter((_, i) => tickets[i]?.details?.error === 'DeviceNotRegistered');
  if (gone.length) await q('delete from devices where id = any($1)', [gone.map((d) => d.id)]);
}
