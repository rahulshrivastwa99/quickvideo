// @ts-check
import { openAsBlob } from 'node:fs';
import { config } from '../config.js';

/**
 * What was said, with the time of every word.
 * With the free "script" provider the words come from the lines shown while recording; the engine places them over the speech.
 * @returns {Promise<{words: {t: string, s: number, e: number}[], text: string}>}
 */
export async function transcribe(wav, script) {
  if (config.STT_PROVIDER === 'script') return { words: [], text: script };
  const form = new FormData();
  form.append('file', await openAsBlob(wav, { type: 'audio/wav' }), 'voice.wav');
  form.append('model', config.SARVAM_STT_MODEL);
  form.append('mode', 'codemix');
  form.append('language_code', 'unknown');
  form.append('timestamp_granularity', 'word');
  const r = await fetch('https://api.sarvam.ai/speech-to-text', {
    method: 'POST',
    headers: { 'api-subscription-key': config.SARVAM_API_KEY || '' },
    body: form,
    signal: AbortSignal.timeout(60000),
  });
  if (!r.ok) throw new Error(`speech to text failed (${r.status})`);
  const j = await r.json();
  const words = (j.words || [])
    .map((w) => ({ t: String(w.text || '').trim(), s: Number(w.start), e: Number(w.end) }))
    .filter((w) => w.t && w.e >= w.s && w.s >= 0);
  return { words, text: String(j.transcript || words.map((w) => w.t).join(' ')) };
}
