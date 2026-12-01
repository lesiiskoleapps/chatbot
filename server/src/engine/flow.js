// Guided script (no AI): 1st/2nd/3rd shy → subjects → price for ONLY the asked subjects → program → name + phone.

const SUBJECTS = [
  ['BS', /(^|[^a-z])(bs|b\.s|business(\s*studies)?|bisnes|biz)([^a-z]|$)|ව්‍යාපාර|බිස්නස්/i],
  ['Econ', /econ|economics|ikon|ඉකොන්|ආර්ථික|arthika/i],
  ['Accounting', /account|accounts|(^|[^a-z])acc([^a-z]|$)|ගිණුම්|ginum|ඇකවුන්ට්|එකවුන්ට්|ඇකවුන්ටින්/i],
];
const ALL_THREE = /(3|තුන|thuna|tuna|three)\s*(ම|ma)?\s*(subject|විෂය)|(subject|විෂය)[^\d]{0,4}(3|තුන)|තුනම|thunama|all\s*(3|three)|okkoma|ඔක්කොම/i;
const OTHER = [
  ['ICT', /(^|[^a-z])ict([^a-z]|$)|අයිසීටී/i], ['Logic', /logic|lojic|ලොජික්|තර්ක/i], ['Dancing', /danc|නැටුම්|නර්තන/i], ['Bio', /(^|[^a-z])bio|ජීව/i],
  ['Art', /(^|[^a-z])arts?([^a-z]|$)|චිත්‍ර/i], ['Maths', /math|ගණිත/i], ['Chemistry', /chem|රසායන/i], ['Physics', /physic|භෞතික/i], ['Geography', /geog|භූගෝල/i],
  ['History', /histor|ඉතිහාස/i], ['Agri', /agri|කෘෂි/i], ['Political Science', /politic|දේශපාලන/i], ['Media', /media|මාධ්‍ය අධ්‍යයන/i], ['Tech', /(^|[^a-z])(sft|et|bst|tech)([^a-z]|$)/i],
];

/** { offered: ['Econ', ...], other: ['Logic', ...] } */
export function parseSubjects(text = '') {
  const t = String(text);
  const offered = ALL_THREE.test(t) ? ['BS', 'Econ', 'Accounting'] : SUBJECTS.filter(([, re]) => re.test(t)).map(([n]) => n);
  const other = OTHER.filter(([, re]) => re.test(t)).map(([n]) => n);
  return { offered, other };
}

/** Message is (mostly) just a list of subjects, e.g. "Econ, Logic, Dancing" */
export function isMostlySubjects(text = '') {
  let t = String(text).toLowerCase();
  for (const [, re] of [...SUBJECTS, ...OTHER]) t = t.replace(new RegExp(re.source, 'gi'), ' ');
  t = t.replace(ALL_THREE, ' ').replace(/[,.&/+\-|]|\b(and|saha|ha)\b|සහ|හා|මගේ|mage|subjects?|විෂයන්?|karanne|කරන්නේ|karana|කරන|mama|මම/gi, ' ');
  return t.trim().split(/\s+/).filter(Boolean).length <= 2;
}

const SHY_WORD = /shy|ෂයි|සයි|shai|try|attempt|වතාව|vathava|parak|පාරක්|පාර/i;
/** 1 / 2 / 3 or 0 */
export function parseShy(text = '', expecting = false) {
  const t = String(text).toLowerCase().replace(/\d{4,}|\d{3,}[\s-]*\d{3,}/g, ' ');   // ignore years / phone numbers
  if (!SHY_WORD.test(t) && !(expecting && t.trim().split(/\s+/).length <= 5)) return 0;
  if (/3\s*(rd|වෙනි)?|third|three|තුන්වෙනි|තුන්වන|tunveni|thunweni|thunveni|thunwana/.test(t)) return 3;
  if (/2\s*(nd|වෙනි)?|second|two|දෙවෙනි|දෙවන|deveni|deweni|dewana/.test(t)) return 2;
  if (/1\s*(st|වෙනි)?|first|one|පළමු|පළවෙනි|පලවෙනි|palaweni|palaveni|mul|මුල්/.test(t)) return 1;
  return 0;
}

export const YES = /^(ow+|ov+|owu|ou|ඔව්|ඔවු|ඔව්වා|yes|ya|yeah|yep|ok+|okay|hari|හරි|kamathi|kamati|කැමතියි|කැමති|ela|එළ|sure|please|👍)(\s|[.!🙏😊👍]|$)/i;
export const NO = /^(na+|naha|nehe|නැ|නෑ|නැහැ|no|nope|epa|එපා|ona na|onna|not now|passe|පස්සේ)(\s|[.!]|$)/i;

/** Price text values for the chosen subjects. */
export function priceFor(subjects, vars = {}) {
  const n = Math.min(Math.max(subjects.length, 1), 3);
  const countText = n === 3 ? 'විෂයන් තුනටම ' : n === 2 ? 'විෂයන් දෙකටම ' : '';
  return { n, monthly: vars['m' + n], sixMonth: vars['p' + n], countText, subjects: subjects.join(', ') };
}
