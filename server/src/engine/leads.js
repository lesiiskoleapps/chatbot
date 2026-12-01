// Phone number + name capture (no AI).

/** All Sri Lankan phone numbers in a text, as 94XXXXXXXXX. */
export function extractPhones(text = '') {
  const out = [];
  const t = String(text).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660));
  const re = /(?:\+?\s*94|0)?[\s-]*7\d(?:[\s-]*\d){7}|(?:\+?\s*94|0)[\s-]*[1-9]\d(?:[\s-]*\d){7}/g;
  for (const m of t.match(re) || []) {
    const p = normalizePhone(m);
    if (p && !out.includes(p)) out.push(p);
  }
  return out;
}

export function normalizePhone(raw = '') {
  let d = String(raw).replace(/\D/g, '');
  if (d.startsWith('0094')) d = d.slice(2);
  if (d.length === 10 && d.startsWith('0')) d = '94' + d.slice(1);
  if (d.length === 9 && d.startsWith('7')) d = '94' + d;
  return /^94\d{9}$/.test(d) ? d : '';
}

/** 94771234567 -> 0771234567 (how staff read it) */
export function displayPhone(p = '') {
  return /^94\d{9}$/.test(p) ? '0' + p.slice(2) : p;
}

const FILLER = [
  /mage\s*nama|mage\s*nam|මගේ\s*නම|මාගේ\s*නම|my\s*name\s*(is)?|name\s*:?|nama\s*:?|නම\s*:?/gi,
  /phone\s*(no|number)?|mobile\s*(no|number)?|contact\s*(no|number)?|tel(ephone)?|number|no\s*[:.]|දුරකථන\s*අංකය|අංකය|ankaya|nomba|nambar/gi,
  /\b(mama|mn|is|and|saha|ha|me|eka|register)\b/gi,
  /(?<=^|\s)(මම|සහ|හා|මෙයයි|මේ|එක|ලියාපදිංචි)(?=\s|$)/g,
  /\+?\d[\d\s-]{6,}/g,
  /[,.:;!?()\-_/\\|*#"'`~]+/g,
];

const NOT_NAME_WORDS = new Set(['kiyada', 'keeyada', 'kohomada', 'monavada', 'monawada', 'mokakda', 'puluvanda', 'puluwanda', 'thiyenawada', 'tiyenavada',
  'කීයද', 'කොහොමද', 'මොනවද', 'මොකක්ද', 'පුළුවන්ද', 'තියෙනවද', 'ලැබෙනවද', 'ok', 'okay', 'hari', 'හරි', 'ඔව්', 'ow', 'ov', 'no', 'නෑ', 'thanks', 'thank', 'ස්තුතියි',
  'hello', 'hi', 'hey', 'ආයුබෝවන්', 'price', 'fee', 'fees', 'class', 'panthi', 'පන්ති', 'subject', 'commerce', 'al', 'what', 'how', 'when', 'where', 'why', 'is', 'are', 'can']);

/** A person's name from a message like "Kamal Perera 0771234567" or "මගේ නම නිමාලි". '' if none. */
export function extractName(text = '') {
  let s = String(text);
  for (const re of FILLER) s = s.replace(re, ' ');
  s = s.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (s.length < 2 || s.length > 40) return '';
  if (!/\p{L}/u.test(s)) return '';
  if (s.split(' ').length > 4) return '';
  if (s.toLowerCase().split(' ').some((w) => NOT_NAME_WORDS.has(w))) return '';
  return s.replace(/\b\p{Ll}/gu, (c) => c.toUpperCase());
}

/** "Use this WhatsApp number" — මේ අංකයම / me numberma / same number */
export function saysSameNumber(text = '') {
  return /(මේ|මෙ|මෙම)\s*(අංකය|අංකෙ|නම්බර්|whatsapp)|මේකම|මේකට|me\s*(ankaya|numbe?r|nambar|nomba)|mekama|mekata\s*call|same\s*number|this\s*number|whatsapp\s*(number|ekata|eka|ankaya)|me number ekata/i.test(text);
}

/** Message starts with "my name is ..." */
export function introducesName(text = '') {
  return /^(mage\s*nama|mage\s*nam|මගේ\s*නම|මාගේ\s*නම|my\s*name\s*is|i\s*am|nama)(?=[\s:]|$)/i.test(String(text).trim());
}
