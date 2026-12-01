// Text folding so Sinhala, Singlish and English spellings of the same question look alike.
// No AI is used here — this is what makes 0-token answers work.

const SI_MAP = {
  'ණ': 'න', 'ළ': 'ල', 'ශ': 'ස', 'ෂ': 'ස',
  'ඛ': 'ක', 'ඝ': 'ග', 'ඡ': 'ච', 'ඣ': 'ජ', 'ඨ': 'ට', 'ඪ': 'ඩ', 'ථ': 'ත', 'ධ': 'ද', 'ඵ': 'ප', 'භ': 'බ',
  'ඟ': 'ග', 'ඬ': 'ඩ', 'ඳ': 'ද', 'ඹ': 'බ',
  'ඈ': 'ඇ', 'ඊ': 'ඉ', 'ඌ': 'උ', 'ඒ': 'එ', 'ඕ': 'ඔ', 'ආ': 'අ',
  'ෑ': 'ැ', 'ී': 'ි', 'ූ': 'ු', 'ේ': 'ෙ', 'ෝ': 'ො', 'ං': 'න',
};
const SI_RE = new RegExp(`[${Object.keys(SI_MAP).join('')}]`, 'g');

export function fold(input = '') {
  let s = String(input).normalize('NFC').toLowerCase();
  s = s.replace(/[‌‍️]/g, '');           // zero-width joiners, emoji variation selector
  s = s.replace(SI_RE, (c) => SI_MAP[c]);
  s = s.replace(/්/g, '');                          // al-lakuna  ්
  s = s.replace(/a\/l|a\.l\.?|\ba l\b/g, ' al ');
  // Singlish spelling variations
  s = s.replace(/th/g, 't').replace(/dh/g, 'd').replace(/w/g, 'v').replace(/ph/g, 'f')
    .replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/aa/g, 'a').replace(/ae/g, 'a')
    .replace(/([a-z])\1+/g, '$1');
  s = s.replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ');           // drop punctuation / emoji
  return s.replace(/\s+/g, ' ').trim();
}

// Words that mean the same thing -> one concept token. Keys are folded at load time.
const SYNONYMS = {
  price: ['price', 'prices', 'prize', 'fee', 'fees', 'cost', 'ganan', 'ganana', 'ganata', 'gasthu', 'gasthuva', 'gasthuwa', 'gastu', 'mila', 'kiyada', 'keeyada', 'kiyak',
    'ගාස්තුව', 'ගාස්තු', 'ගාණ', 'ගණන', 'ගාන', 'ගාණක්', 'මිල', 'කීයද', 'කීයක්', 'කියද', 'salli', 'සල්ලි', 'mudal', 'mudala', 'මුදල', 'how much', 'rs', 'රු'],
  pay: ['pay', 'payment', 'gevanna', 'gewanna', 'gevanne', 'gewanne', 'ගෙවන්න', 'ගෙවන්නේ', 'ගෙවීම', 'deposit', 'bank', 'cash', 'cod'],
  time: ['time', 'times', 'velava', 'velave', 'වෙලාව', 'වේලාව', 'වේලාවන්', 'වෙලාවල්', 'kiyatada', 'keeyatada', 'කීයටද', 'කීයට', 'days', 'day', 'davas', 'davasa', 'dawas', 'දවස්', 'දවසේ', 'දවස',
    'schedule', 'timetable', 'kawadada', 'kavadada', 'කවදද', 'monday', 'tuesday', 'thursday', 'friday', 'අඟහරුවාදා', 'බ්‍රහස්පතින්දා', 'සිකුරාදා', 'sikurada', 'angaharuvada', 'brahaspatinda', 'ratri', 'රාත්‍රී', 'night'],
  teacher: ['teacher', 'teachers', 'sir', 'sirla', 'sirlage', 'ගුරු', 'ගුරුවරු', 'ගුරුවරයා', 'ගුරුවරුන්', 'guru', 'guruvaru', 'සර්', 'සර්ලා', 'lecturer', 'madam', 'miss', 'kauda', 'කවුද', 'උගන්වන්නේ', 'ugannanne', 'උගන්නන්නේ'],
  recording: ['recording', 'recordings', 'record', 'recodin', 'rekodin', 'රෙකෝඩින්', 'රෙකෝඩ්', 'රෙකෝඩිං', 'video', 'videos', 'vidiyo', 'වීඩියෝ', 'replay', 'later', 'pasuva', 'පසුව', 'balanna', 'බලන්න', 'නරඹන්න'],
  app: ['app', 'apps', 'ඇප්', 'ඇප්එක', 'mobile', 'playstore', 'android', 'iphone', 'login', 'ලොගින්'],
  register: ['register', 'registration', 'regist', 'ලියාපදිංචි', 'liyapadinchi', 'liyapadinci', 'join', 'joining', 'එකතු', 'ekatu', 'ekathu', 'sambanda', 'sambandha', 'සම්බන්ධ', 'enroll', 'admission', 'apply', 'ඇතුලත්'],
  paper: ['paper', 'papers', 'ප්‍රශ්න', 'prasna', 'prashna', 'pathra', 'patra', 'පත්‍ර', 'model', 'past', 'pack', 'set', 'kattalaya', 'කට්ටලය', 'කට්ටලයක්'],
  medium: ['medium', 'madya', 'madhya', 'මාධ්‍ය', 'මාධ්‍යය', 'english', 'ඉංග්‍රීසි', 'ingrisi', 'tamil', 'දෙමළ', 'demala', 'sinhala', 'සිංහල'],
  subject: ['subject', 'subjects', 'visaya', 'vishaya', 'විෂය', 'විෂයක්', 'විෂයන්', 'bs', 'business', 'econ', 'economics', 'accounting', 'account', 'accounts', 'ගිණුම්', 'ginum', 'ආර්ථික', 'arthika', 'ව්‍යාපාර', 'vyapara'],
  one: ['eka', 'ekak', 'එක', 'එකක්', 'one', 'only', 'vitarak', 'witharak', 'විතරක්', 'පමණක්', 'dekak', 'දෙකක්', 'two', 'deka'],
  months: ['month', 'months', 'masa', 'මාස', 'මාසය', 'මාසෙට', 'masayata', 'haya', 'හය', 'six', '6', 'duration', 'kalaya', 'කාලය', 'කොච්චර', 'kochchara'],
  seminar: ['seminar', 'seminars', 'samantrana', 'sammanthrana', 'සම්මන්ත්‍රණ', 'workshop', 'amaru', 'අමාරු'],
  free: ['free', 'nomile', 'නොමිලේ', 'නොමිලයේ', 'gana nathuva'],
  delivery: ['post', 'postal', 'delivery', 'deliver', 'courier', 'තැපැල්', 'tapal', 'tepal', 'gedarata', 'ගෙදරට', 'නිවසට', 'nivasata', 'තැපැල්කරු', 'postman'],
  live: ['live', 'zoom', 'sajivi', 'සජීවී', 'සජීවීව', 'online', 'ඔන්ලයින්', 'physical'],
  class: ['class', 'classes', 'panti', 'panthi', 'පන්ති', 'පන්තිය', 'පන්තියට', 'pantiya'],
  possible: ['puluvanda', 'puluwanda', 'පුළුවන්ද', 'pass', 'ගොඩදාගන්න', 'godadaganna', 'godadanna', 'ගොඩ', 'results', 'ප්‍රතිඵල', 'enough', 'hariyanavada', 'හරියනවද', 'possible'],
  group: ['group', 'groups', 'ගෲප්', 'ගෘප්', 'tute', 'tutes', 'ටියුට්', 'notes', 'satahan', 'සටහන්', 'note'],
  offer: ['offer', 'discount', 'special', 'visesa', 'විශේෂ', 'dimanava', 'දීමනාව', 'limited', 'seats', 'ඉඩ'],
  syllabus: ['syllabus', 'sillabus', 'නිර්දේශය', 'nirdesaya', 'cover', 'avaranaya', 'ආවරණය', 'theory', 'tiyori', 'තියරි', 'full'],
  get: ['labenne', 'ලැබෙන්නේ', 'ලැබෙනවද', 'labenavada', 'labenawada', 'monavada', 'monawada', 'මොනවද', 'include', 'included', 'facilities', 'thiyenne', 'ලැබෙන', 'denawada', 'දෙනවද'],
};

const SYN = new Map();
for (const [concept, words] of Object.entries(SYNONYMS)) {
  for (const w of words) {
    const f = fold(w);
    if (f) SYN.set(f, concept);
  }
}

/** Concept tokens found in a folded text, e.g. "fee kiyada" -> ['§price']. */
export function concepts(folded) {
  const out = new Set();
  const words = folded.split(' ');
  for (let i = 0; i < words.length; i++) {
    const one = SYN.get(words[i]);
    if (one) out.add('§' + one);
    if (i + 1 < words.length) {
      const two = SYN.get(words[i] + ' ' + words[i + 1]);
      if (two) out.add('§' + two);
    }
    // Sinhala words often have case endings: "ගාස්තුවට", "පන්තිවලට" – try the start of the word
    if (!one && words[i].length > 4) {
      for (let cut = words[i].length - 1; cut >= 3; cut--) {
        const c = SYN.get(words[i].slice(0, cut));
        if (c) { out.add('§' + c); break; }
      }
    }
  }
  return [...out];
}

const RELATED = ['al', 'commerce', 'comerce', 'කොමර්ස්', 'ලේසි', 'lesi', 'ඉස්කෝලේ', 'iskole', 'school', 'exam', 'විභාගය', 'විභාග', 'student', 'සිසු', 'lamaya',
  'ළමයා', 'දුව', 'පුතා', 'duva', 'puta', 'grade', 'ශ්‍රේණිය', '2025', '2026', '2027', '2028', 'batch', 'course', 'පාඨමාලා', 'පාඨමාලාව', 'patamala', 'padam', 'පාඩම්', 'study', 'igena', 'ඉගෙන']
  .map(fold);

/** Is this message about the course at all? (cheap local check so unrelated chat costs 0 tokens) */
export function looksRelated(text) {
  const f = fold(text);
  const words = f.split(' ');
  if (words.some((w) => RELATED.includes(w) || RELATED.some((r) => r.length > 4 && w.startsWith(r)))) return true;
  return concepts(f).some((c) => !WEAK.has(c));
}
const WEAK = new Set(['§one', '§get', '§possible', '§free']);   // too common to prove the message is about the course
