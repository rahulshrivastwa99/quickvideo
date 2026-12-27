// @ts-check
// Reads prices, good points and scene cues out of Hindi, English or mixed speech.
const DEV = '०१२३४५६७८९';
export const digits = (s) => s.replace(/[०-९]/g, (c) => String(DEV.indexOf(c)));
/** Same letters in one form, so ज़/ज and commas do not matter. @param {string} s */
export const norm = (s) =>
  digits(
    s
      .normalize('NFD')
      .replace(/\u093c/g, '')
      .normalize('NFC'),
  )
    .toLowerCase()
    .replace(/(\d),(?=\d)/g, '$1')
    .replace(/[^\p{L}\p{M}\p{N}₹%]+/gu, ' ')
    .trim();

const U =
  'शून्य एक दो तीन चार पांच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चौवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्यासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे'.split(
    ' ',
  );
const NUM = new Map(U.map((w, i) => [norm(w), i]));
for (const [w, n] of /** @type {[string, number][]} */ ([
  ['पाँच', 5],
  ['छः', 6],
  ['छे', 6],
  ['निन्यानबे', 99],
  ['पन्द्रह', 15],
  ['one', 1],
  ['two', 2],
  ['three', 3],
  ['four', 4],
  ['five', 5],
  ['six', 6],
  ['seven', 7],
  ['eight', 8],
  ['nine', 9],
  ['ten', 10],
  ['twenty', 20],
  ['thirty', 30],
  ['forty', 40],
  ['fifty', 50],
  ['sixty', 60],
  ['seventy', 70],
  ['eighty', 80],
  ['ninety', 90],
]))
  NUM.set(norm(w), n);
const MUL = new Map(
  /** @type {[string, number][]} */ ([
    ['सौ', 100],
    ['hundred', 100],
    ['हजार', 1000],
    ['thousand', 1000],
    ['लाख', 100000],
    ['lakh', 100000],
  ]).map(([w, n]) => [norm(w), n]),
);
// Half and quarter words: ढाई हज़ार is 2,500 and साढ़े तीन सौ is 350.
const FIXED = new Map([
  [norm('ढाई'), 2.5],
  [norm('डेढ़'), 1.5],
]);
const SHIFT = new Map([
  [norm('साढ़े'), 0.5],
  [norm('सवा'), 0.25],
  [norm('पौने'), -0.25],
]);
const RUPEE = new Set(['रुपये', 'रुपए', 'रुपया', 'रूपये', 'रूपए', 'rupees', 'rupee', 'rs', '₹'].map(norm));
const PRICE = new Set(
  ['दाम', 'कीमत', 'क़ीमत', 'price', 'प्राइस', 'रेट', 'rate', 'सिर्फ', 'केवल', 'only', 'मात्र'].map(norm),
);

/** Price in rupees, or null when none was clearly said. @param {string} text */
export function findPrice(text) {
  const w = norm(text).replace(/₹/g, ' ₹ ').split(/\s+/).filter(Boolean);
  /** @type {{value: number, score: number} | null} */
  let best = null;
  for (let i = 0; i < w.length; i++) {
    let j = i;
    let total = 0;
    let part = 0;
    let any = false;
    let shift = 0;
    for (; j < w.length; j++) {
      if (!any && !shift && SHIFT.has(w[j])) {
        shift = SHIFT.get(w[j]) ?? 0;
        if (MUL.has(w[j + 1])) {
          part = 1 + shift;
          any = true;
        }
        continue;
      }
      const said = /^\d+$/.test(w[j]) ? Number(w[j]) : (NUM.get(w[j]) ?? FIXED.get(w[j]));
      const n = said === undefined || any ? said : said + shift;
      const m = MUL.get(w[j]);
      if (n !== undefined) {
        part += n;
        any = true;
      } else if (m && (any || m === 100)) {
        if (m === 100) part = (part || 1) * 100;
        else {
          total += (part || 1) * m;
          part = 0;
        }
        any = true;
      } else break;
    }
    if (!any) continue;
    const value = total + part;
    const near = RUPEE.has(w[j]) || w[i - 1] === '₹' || RUPEE.has(w[i - 1]);
    const hint = w.slice(Math.max(0, i - 3), i).some((x) => PRICE.has(x));
    if (value >= 5 && value < 1e7 && Number.isInteger(value) && (near || (hint && value >= 10))) {
      const score = (near ? 2 : 0) + (hint ? 1 : 0);
      if (!best || score >= best.score) best = { value, score };
    }
    i = j;
  }
  return best ? best.value : null;
}

const GOOD = [
  'हल्का',
  'मजबूत',
  'आरामदायक',
  'आराम',
  'टिकाऊ',
  'असली',
  'शुद्ध',
  'ताजा',
  'सॉफ्ट',
  'मुलायम',
  'वॉटरप्रूफ',
  'गारंटी',
  'वारंटी',
  'फ्री डिलीवरी',
  'होम डिलीवरी',
  'प्योर कॉटन',
  'कॉटन',
  'हैंडमेड',
  'ब्रांडेड',
  'नया डिजाइन',
  'बढ़िया क्वालिटी',
  'waterproof',
  'cotton',
  'warranty',
  'guarantee',
  'free delivery',
  'home delivery',
  'soft',
  'strong',
  'lightweight',
  'comfortable',
  'branded',
  'handmade',
  'original',
];
/** Good points that were really said, at most three. @param {string} text */
export function findFeatures(text) {
  const t = ` ${norm(text)} `;
  /** @type {string[]} */
  const out = [];
  for (const g of GOOD) {
    const n = norm(g);
    if (t.includes(` ${n} `) && !out.some((o) => norm(o).includes(n))) out.push(g);
  }
  return out.sort((a, b) => t.indexOf(` ${norm(a)} `) - t.indexOf(` ${norm(b)} `)).slice(0, 3);
}

const any = (text, words) => {
  const t = ` ${norm(text)} `;
  return words.some((w) => t.includes(` ${norm(w)} `));
};
export const saysRange = (t) =>
  any(t, [
    'रंग',
    'रंगों',
    'कलर',
    'कलर्स',
    'डिजाइन',
    'डिज़ाइन',
    'डिजाइनें',
    'वैरायटी',
    'साइज',
    'color',
    'colors',
    'colour',
    'colours',
    'designs',
    'variety',
    'कलेक्शन',
    'collection',
  ]);
export const saysCall = (t) =>
  any(t, [
    'आइए',
    'आइये',
    'आओ',
    'आएं',
    'आएँ',
    'पधारें',
    'कॉल',
    'ऑर्डर',
    'संपर्क',
    'व्हाट्सएप',
    'whatsapp',
    'call',
    'visit',
    'order',
    'come',
  ]);
export const saysPrice = (t) =>
  findPrice(t) !== null || any(t, ['दाम', 'कीमत', 'price', 'प्राइस', 'रेट']);
/** The words printed on a reel follow the language that was spoken, not the language of the app. */
export const spokenLang = (text, fallback) =>
  /[\u0900-\u097f]/.test(text) ? 'hi' : /[a-z]{2}/i.test(text) ? 'en' : fallback;
/** Does the line contain a word from the phrase? */
export const mentions = (line, phrase) => {
  const l = new Set(norm(line).split(' '));
  return norm(phrase)
    .split(' ')
    .some((w) => w.length > 2 && l.has(w));
};
/** Keep an AI answer only if its words were spoken or typed. */
export const grounded = (phrase, source) => {
  const s = ` ${norm(source)} `;
  const w = norm(phrase).split(' ').filter(Boolean);
  return (
    w.length > 0 &&
    w.filter((x) => s.includes(` ${x} `)).length / w.length >= 0.6 &&
    w.filter((x) => /\d/.test(x)).every((x) => s.includes(` ${x} `))
  );
};
