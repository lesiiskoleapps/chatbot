// Default settings + the call-center script (corrected Sinhala) turned into trained answers.
// Everything here is editable later in the admin panel (Settings / Script / Training).

export const SCRIPT_VERSION = 2;   // bump when SCRIPT_KNOWLEDGE changes → old script answers are replaced on start

const VIDEOS = `✅ දරුවන් පන්තිය සමඟ සම්බන්ධ වී ඉගෙන ගන්නා ආකාරය
https://www.facebook.com/share/v/1D1nJ2ceYR/
https://www.facebook.com/share/v/1EBDrCBncn/
https://www.facebook.com/share/v/1fvdLBUaqu/

✅ ගුරුවරුන් ගැන
ගුරුවරුන් තිදෙනා – https://www.facebook.com/share/v/154smCXjAaB/
Econ – https://www.facebook.com/share/v/1JaN3LXfnK/
BS – https://www.facebook.com/share/v/19w1NTkixX/
Accounting – https://www.facebook.com/share/v/1EFmiLsaNn/`;

export const DEFAULT_SETTINGS = {
  botEnabled: true,
  publicChatEnabled: true,
  scriptVersion: 0,

  // Values used in answers as {{m3}} etc. Change a price here once — every answer updates.
  vars: {
    courseName: 'ලේසි ඉස්කෝලේ A/L Commerce',
    m1: '500',        // 1 subject – per month
    m2: '1,000',      // 2 subjects – per month
    m3: '1,250',      // 3 subjects – per month
    p1: '5,000',      // 1 subject – 6 months (paid once)
    p2: '6,000',      // 2 subjects – 6 months
    p3: '7,500',      // 3 subjects – 6 months
    hotline: '070 480 0060',
  },

  // Fixed messages (guided script + lead capture)
  messages: {
    welcome: 'ආයුබෝවන්! 🙏 {{courseName}} පාඨමාලාවට සාදරයෙන් පිළිගන්නවා.',
    askShy: 'ඔයා *1st shy* කරන කෙනෙක්ද, *2nd shy* කරන කෙනෙක්ද, *3rd shy* කරන කෙනෙක්ද?',
    askSubjects: 'හරි 👍 ඔයා උසස් පෙළට කරන විෂයන් මොනවද?',
    subjectsNone: 'දැනට අපේ පාඨමාලාවේ තියෙන්නේ *Business Studies, Econ, Accounting* විෂයන් විතරයි. ඔයාට මේ විෂයන් තුනෙන් ඕනෑම විෂය ගණනක් ලබාගන්න පුළුවන්.\nඔයාට අවශ්‍ය විෂයන් මොනවද?',
    priceOffer: 'හරි 👍 ඔයාට අපෙන් *{{subjects}}* ඉගෙන ගන්න පුළුවන්. {{countText}}මාසික අය කිරීම රු. {{monthly}}/= පමණයි (මාස 6ටම එකවර රු. {{sixMonth}}/=).\n\nඔයාට අපේ වැඩසටහන ගැන දැනගන්න කැමතිද?',
    pitch: `මේක තවත් එක පන්තියක් විතරක්ම නෙමෙයි 👇

✅ කෙටි සටහන් වීඩියෝ හරහා සම්පූර්ණ විෂය නිර්දේශයම කෙටියෙන් Cover කරන්න පුළුවන්
✅ Live Paper Class හරහා ප්‍රශ්නයක් කරන විදිහ හරියටම ගොඩදාන්න පුළුවන්
✅ Smart Quiz හරහා MCQ practice කරන්න පුළුවන්
✅ ඉගැන්වීම් කටයුතු කරන්නේ App එකක් හරහා – Recordings අවුරුද්දක් නැවත නැවත බලන්න පුළුවන්`,
    pitchPass: '🎯 ඔයාට මාස හයෙන් A/L Commerce ගොඩ දාගන්න පුළුවන්!',
    notInterested: 'හරි 👍 ඕනෑම වෙලාවක ප්‍රශ්නයක් තියෙනවා නම් අහන්න 😊',
    cta: '📞 සම්බන්ධ වීමට අවශ්‍ය විස්තර Call එකකින් ලබා දෙන්නම්. ඔයාගේ *නම* සහ *දුරකථන අංකය* එවන්න.',
    askName: 'ස්තුතියි! 🙏 ඔයාගේ නම කියන්න පුළුවන්ද?',
    askPhone: 'ස්තුතියි {{name}}! 🙏 අපට ඔයාට කතා කරන්න පුළුවන් දුරකථන අංකය එවන්න.\n(මේ WhatsApp අංකයම නම් "මේ අංකයම" කියලා එවන්න)',
    leadSaved: `ස්තුතියි {{name}}! 🙏 ඔබ අප වෙත තැබූ විශ්වාසය අපට ඉතා වටිනා දෙයක්. අප ආයතනයෙන් ඔබව ({{phone}}) දුරකථන ඇමතුමක් හරහා සම්බන්ධ කරගනු ඇත.

ඒ අතරතුර, පහත වීඩියෝ නරඹා මෙම වැඩසටහන ගැන වැඩි විස්තර දැනගන්න 👇

${VIDEOS}

අදම ඔබේ දරුවාගේ සාර්ථක අනාගතයට පළමු පියවර තබන්න! 🌟`,
    duplicate: 'ඔබේ අංකය ({{phone}}) දැනටමත් අප සතුව තියෙනවා ✅\nඅපේ නිලධාරියෙක් ඉක්මනින් ඔබට කතා කරනවා. තවත් ප්‍රශ්නයක් තියෙනවා නම් අහන්න 😊',
    hold: 'ඔබේ ප්‍රශ්නයට නිවැරදි පිළිතුර ලබාදීමට අපේ ගුරු මණ්ඩලයට යොමු කළා 🙏 ඉක්මනින්ම පිළිතුරු ලබාදෙනවා.',
    thanks: 'ස්තුතියි! 🙏 තවත් ප්‍රශ්නයක් තියෙනවා නම් අහන්න.',
    media: 'කරුණාකර ඔබේ ප්‍රශ්නය text message එකක් ලෙස එවන්න 🙏',
  },

  bot: {
    guidedFlow: true,       // script order: shy → subjects → price → program → name + phone
    directScore: 0.5,       // trained answer used directly (0 tokens) at or above this match score (0–1)
    relatedScore: 0.45,     // a match this close means the message is about the course (even with no keyword)
    contextScore: 0.2,      // answers above this are given to the AI as hints
    ctaEvery: 3,            // outside the guided flow: ask for name + phone every N bot replies until we have them
    holdWhenUnknown: true,  // no answer: send the "hold" message
    localGate: true,        // skip trainers/AI for messages that clearly aren't about the course (saves tokens)
    maxRepliesPerHour: 30,  // per chat, spam guard
    debounceSeconds: 4,     // WhatsApp: wait for quick follow-up messages and answer once
    autoResumeMinutes: 60,  // after an admin reply, bot pauses in that chat this long (0 = until "Resume")
    replyToMedia: true,     // voice/image: send the "media" message
  },

  // Questions the script can't answer → trainers on WhatsApp → AI if nobody answers in time
  trainers: {
    enabled: true,
    mode: 'round_robin',    // round_robin = one trainer per question (takes turns) | all = every active trainer
    waitMinutes: 10,        // no trainer answer in this time → AI answers (if AI is on), else stays in Unanswered
    aiAfterWait: true,
    notifyOnAi: true,       // tell the trainer(s) what the AI answered
    sendTests: true,        // also send questions from the admin test chat (marked TEST)
  },

  ai: {
    enabled: true,          // only works when OPENAI_API_KEY is set
    model: '',              // '' = latest default (OPENAI_MODEL in .env, else gpt-6.2-sol)
    reasoningEffort: 'low', // low = few hidden "thinking" tokens. '' = don't send (older models)
    maxTokens: 500,         // includes reasoning tokens on GPT-5/6 models
    autoLearn: true,        // save AI answers as "pending" knowledge — the same question next time costs 0 tokens
    historyMessages: 4,
  },

  // Script editor: when you save a new script, rebuild the bot's script answers automatically
  script: {
    text: '',               // the full script (pasted or uploaded .docx)
    autoApply: true,
    mode: 'quick',          // quick = no AI (0 tokens) | ai = AI reads the script once, fixes Sinhala, writes many question examples
    updatedAt: null,
  },

  // Short English facts for the AI (English = fewer tokens than Sinhala). The AI still replies in Sinhala.
  facts: `Course: Lesi Iskole A/L Commerce (Sri Lanka). Sinhala medium only. Subjects: Business Studies (BS), Economics (Econ), Accounting only (no ICT, Bio, Arts, Logic etc.).
6-month course covering the whole A/L syllabus from the beginning; anyone (also people with a job, 1st/2nd/3rd shy) can pass A/L Commerce in 6 months.
Fees: 1 subject Rs {{m1}}/month (Rs {{p1}} for 6 months); 2 subjects Rs {{m2}}/month (Rs {{p2}}); 3 subjects Rs {{m3}}/month (Rs {{p3}}). The 6-month fee is paid at once (not month by month).
Included: Short Note videos cover the whole syllabus; Live paper classes on Zoom - 24 full papers per subject (72 for 3 subjects), each paper follows the previous week's short-note lessons; theory, revision and papers all covered; Smart MCQ quizzes in the app; free seminar series for hard lessons; free full paper set delivered home; Lesi Iskole mobile app with lessons and recordings (rewatch for 1 year); WhatsApp group with tutes; learn from anywhere.
Teachers: BS - Madhava Dhananjaya sir (Wayamba University, management graduate); Econ - Ashoka Munasinghe sir (Sri Jayewardenepura University, management graduate); Accounting - Deepthi Chathuranga sir (Sri Jayewardenepura University, management graduate).
Class times: Econ Tuesday 7.30-10.30 pm; BS Thursday 7.30-10.30 pm; Accounting Friday 7.30-10.30 pm. Missed a live class -> watch the recording in the app.
To join: send name, phone number and the subjects you want; an officer calls back with details. Problems with tutes/paper pack: call {{hotline}}.`,

  report: {
    enabled: true,
    groups: [],             // WhatsApp group ids (pick in admin → WhatsApp)
    numbers: [],            // or single numbers, e.g. 94771234567
    minute: 0,              // send at hh:00
    startHour: 8,           // first report 8:00 (covers 7–8)
    endHour: 22,            // last report 22:00
    includeLeadList: true,  // list this hour's names + numbers in the report
  },
};

const S = (tag, questions, answer) => ({ tag, questions, answer, source: 'script', status: 'active' });

// Tags with special meaning: intro → starts the guided flow (asks 1st/2nd/3rd shy); price → asks subjects.
export const SCRIPT_KNOWLEDGE = [
  S('intro', [
    'hi', 'hello', 'hey', 'ආයුබෝවන්', 'හායි', 'හලෝ', 'ayubowan', 'good morning', 'good evening', 'info', 'details', 'විස්තර', 'විස්තර දෙන්න', 'vistara', 'vistara denna',
    'A/L Commerce පන්ති ගැන විස්තර දැනගන්න කැමතියි', 'Class eka gana wisthara ewanna puluwan da', 'Hi ! ආයුබෝවන්!!! උසස්පෙළ ජය ගන්න අපෙන් අත්වැලක්',
    'ආයුබෝවන්! මට මේ ගැන වැඩිදුර තොරතුරු ලබා ගත හැකි ද?', 'more info', 'i want to know more', 'can i get details', 'al commerce class', 'commerce class', 'කොමර්ස් පන්ති',
    'mokakda me course eka', 'course details', 'interested', 'kamathi', 'tell me about the course', 'al class gana kiyanna', 'visthara ewanna', 'class details',
  ], '{{welcome}}\n{{askShy}}'),

  S('price', [
    'Full payment eka kiyada ethkot', 'Clz free ek kiyad', 'class fee kiyada', 'ගාස්තුව කීයද', 'පන්ති ගාස්තුව කීයද', 'ගාණ කීයද', 'fee kiyada', 'fees', 'price', 'price eka kiyada',
    'ganan kiyada', 'panthiye gana kiyada', 'class eke gana kiyada', 'gasthuwa kiyada', 'how much', 'how much is the course', 'course fee', 'full payment', 'sampurna gasthuwa', 'mila kiyada', 'gewanna ona kiyada',
  ], 'ඔයාට ඕනේ විෂයන් මොනවද? 🙂\nEcon, Accounting, BS විෂයන් තුනටම මාස 6ටම රු. {{p3}}/= (මාසිකව රු. {{m3}}/=).\nකැමති විෂයක් හෝ විෂයන් දෙකක් විතරක් ගන්නත් පුළුවන්.'),

  S('monthly', [
    'Masetma subject 3t 1500ida', 'මාසෙට කීයද', 'masayata kiyada', 'monthly fee', 'monthly kiyada', 'mase ekata kiyada', 'මාසික ගාස්තුව', 'subject 3ta maseta kiyada', 'per month',
  ], 'Business Studies, Econ, Accounting විෂයන් තුනටම මාසයකට රු. {{m3}}/= යි. (මාස 6ටම එකවර රු. {{p3}}/=)\nඔයාට පන්තියට සම්බන්ධ වෙන්න අවශ්‍යද?'),

  S('pay_once', [
    'Masen maset payment karnn puluwanda', 'මාසෙන් මාසෙට ගෙවන්න පුළුවන්ද', 'monthly pay karanna puluwanda', 'installment', 'kotas walata gewanna puluwanda', 'can i pay monthly',
  ], 'මාස හයේ ගාස්තුව එකවර ගෙවන්න ඕනේ. මාස හයටම විෂයන් තුනටම රු. {{p3}}/= යි ✅\nඅවුරුද්දක් අපි Recordings බලන්න දෙනවා.'),

  S('not_18000', [
    'Miss mulu payment ekama 18000i neda', '18000 da', 'full payment eka 18000 da', 'mulu gana 18000 da', 'මුළු ගාස්තුව 18000 ද', '6 masetama 18000',
  ], 'නැහැ 🙂 Econ, Accounting, BS විෂයන් තුනටම මාස හයටම රු. {{p3}}/= යි. මාසෙන් මාසෙට වෙන වෙනම ගෙවන්න අවශ්‍ය නැහැ.'),

  S('subject_prices', [
    'eka subject ekakata kiyada', 'එක විෂයකට කීයද', 'subject dekakata kiyada', 'one subject price', 'subjects dekak witharak', 'eka subject ekak witharak ganna puluwanda',
    'විෂයන් දෙකක් විතරක් ගන්න පුළුවන්ද', 'only one subject', 'විෂයන් තුනම ගන්න ඕනද',
  ], 'ඔව්, ඔයාට අවශ්‍ය විෂයන් විතරක් ගන්න පුළුවන් 👍\n• එක් විෂයක් – මාසිකව රු. {{m1}}/= (මාස 6ටම රු. {{p1}}/=)\n• විෂයන් දෙකක් – මාසිකව රු. {{m2}}/= (රු. {{p2}}/=)\n• විෂයන් තුනම – මාසිකව රු. {{m3}}/= (රු. {{p3}}/=)\nඔයාට අවශ්‍ය විෂයන් මොනවද?'),

  S('how_join', [
    'Kohomada sambanda wenne', 'සම්බන්ධ වෙන්නේ කොහොමද', 'join wenne kohomada', 'register wenne kohomada', 'how to register', 'how to join', 'ලියාපදිංචි වෙන්නේ කොහොමද',
    'i want to join', 'mata join wenna one', 'register venna one', 'join venna', 'apply karanne kohomada', 'admission',
  ], 'සම්බන්ධ වීමට අවශ්‍ය විස්තර Call එකකින් ලබා දෙන්නම් 📞\nඔයාගේ *නම*, *දුරකථන අංකය* සහ ඔයාට අවශ්‍ය *විෂයන්* එවන්න.'),

  S('details_call', [
    'Mt lesi iskole gena details tikk oni', 'lesi iskole gana details', 'ලේසි ඉස්කෝලේ ගැන විස්තර', 'lesi iskole kiyanne mokakda', 'about lesi iskole',
  ], 'ඔයාගේ *නම* සහ *දුරකථන අංකය* ලබා දෙන්න පුළුවන්ද? Call එකකින් සියලු විස්තර ලබා දෙන්නම් 📞'),

  S('ict', [
    'ICT විෂය තියෙනවාද', 'ICT thiyenawada', 'ict subject eka thiyeda', 'ICT da', 'ict karanna puluwanda',
  ], 'ICT විෂය මේ පාඨමාලාවේ නැහැ. තියෙන්නේ Business Studies, Econ, Accounting. ඔයාට මේ විෂයන් තුනෙන් ඕනෑම විෂය ගණනක් ලබාගන්න පුළුවන් 👍'),

  S('other_streams', [
    'Bio nadda', 'Art visayan thiyeda', 'arts subjects thiyenawada', 'maths thiyenawada', 'science thiyenawada', 'logic thiyenawada', 'other subjects', 'වෙනත් විෂයන් තියෙනවද',
    'bio තියෙනවද', 'tech subjects', 'sinhala subject thiyenawada',
  ], 'දැනට අපේ පාඨමාලාවේ තියෙන්නේ A/L Commerce විෂයන් – *Business Studies, Econ, Accounting* විතරයි.'),

  S('from_beginning', [
    'Mula idala padam kiyala denawada', 'මුල ඉඳන් උගන්වනවද', 'mula idan uganwanawada', 'mula idan karanawada', 'mul idan karanawada', 'from the beginning', 'basic idan', 'zero idan', 'mukuth danne na',
  ], 'ඔව් 👍 සම්පූර්ණ විෂය නිර්දේශයම මුල ඉඳන් සරලව Cover කරගන්න පුළුවන්.'),

  S('hotline', [
    'Miss mt tham tute set eka hamune nane', 'tute set eka hambune na', 'tute awe na', 'paper pack eka awe na', 'පොත් ආවේ නැහැ', 'app eka wada na', 'login wenna ba', 'problem ekak',
    'complain', 'call karanna number eka', 'contact number', 'hotline',
  ], '📞 {{hotline}} මේ දුරකථන අංකයට Call එකක් ගන්න. විස්තර ලබා දෙයි 🙏'),

  S('job', [
    'මම ජොබ් එකක් කරන කෙනෙක්', 'job ekak karana kenek', 'i am working', 'රැකියාවක් කරනවා', 'wada karana kenek', 'time na', 'office yana kenek', 'can working people join',
    'parana kenek', 'age wadi', 'kalin al kala',
  ], 'ඕනෑම කෙනෙකුට මෙම පාඨමාලාව හරහා මාස හයෙන් A/L ගොඩ දාන්න පුළුවන් 💪\nEcon, Accounting, BS විෂයන් තුනෙන් ඔබට අවශ්‍ය විෂයන් මොනවද?'),

  S('features', [
    'මොනවද ලැබෙන්නේ', 'පාඨමාලාවෙන් ලැබෙන දේ', 'monawada labenne', 'what do i get', 'what is included', 'facilities', 'පහසුකම් මොනවද', 'course eke thiyana deval', 'labena deval',
    'mokakda wenas', 'why lesi iskole', 'wishesha mokakda', 'විශේෂත්වය මොකක්ද',
  ], `පාඨමාලාවෙන් ඔයාට ලැබෙන දේ 👇

✅ BS, Econ, Accounting විෂයන් තුනම ඉගෙන ගැනීමේ අවස්ථාව
✅ Theory පාඩම් සඳහා Short Note Videos
✅ Live Classes හරහා එක් විෂයකට සම්පූර්ණ ප්‍රශ්න පත්‍ර 24ක්
✅ අමාරු පාඩම් සඳහා නොමිලේ සම්මන්ත්‍රණ මාලාවක්
✅ නොමිලේ සම්පූර්ණ ප්‍රශ්න පත්‍ර කට්ටලයක් නිවසටම
✅ Lesi Iskole Mobile App එකෙන් පාඩම් සහ Recordings
✅ WhatsApp Group එකෙන් Tutes සහ අමතර ඉගෙනුම් ද්‍රව්‍ය
✅ Smart Quiz හරහා MCQ practice

මාස හයක් ඇතුළත සම්පූර්ණ විෂය නිර්දේශයම ආවරණය කරනවා.`),

  S('teachers', [
    'ගුරුවරු කවුද', 'උගන්වන්නේ කවුද', 'sir la kauda', 'sirla kawda', 'teachers', 'who teaches', 'accounting sir kauda', 'econ sir kauda', 'bs sir kauda', 'ugannanne kauda',
    'teacher kauda', 'accounting කරන්නේ කවුද', 'econ කරන්නේ කවුද', 'අපේ ගුරුවරු',
  ], `👨‍🏫 අපේ පාඨමාලාව මෙහෙයවන්නේ විශ්වවිද්‍යාල උපාධිධාරී, දිවයිනේ විශිෂ්ට ප්‍රතිඵල බිහිකළ ගුරුවරුන් පිරිසක්:

• *BS* – මාධව ධනංජය සර් (වයඹ විශ්වවිද්‍යාලයේ කළමනාකරණ උපාධිධාරී)
• *Econ* – අශෝක මුණසිංහ සර් (ශ්‍රී ජයවර්ධනපුර විශ්වවිද්‍යාලයේ කළමනාකරණ උපාධිධාරී)
• *Accounting* – දීප්ති චතුරංග සර් (ශ්‍රී ජයවර්ධනපුර විශ්වවිද්‍යාලයේ කළමනාකරණ උපාධිධාරී)`),

  S('times', [
    'පන්ති කීයටද', 'පන්ති තියෙන්නේ කවදද', 'panthi kiyatada', 'class time', 'class times', 'davas monawada', 'kawadada class', 'time table', 'which days', 'පන්ති පැවැත්වෙන වේලාවන්',
    'econ class eka kawadda', 'accounting class eka kawadada', 'bs class day', 'thursday class eka', 'friday class eka', 'what time',
  ], `🗓️ පන්ති පැවැත්වෙන වේලාවන්:

• *Econ* – අඟහරුවාදා රාත්‍රී 7.30 – 10.30
• *BS* – බ්‍රහස්පතින්දා රාත්‍රී 7.30 – 10.30
• *Accounting* – සිකුරාදා රාත්‍රී 7.30 – 10.30

පන්තිවලට සජීවීව සහභාගී වෙන්න බැරි වුණත් App එකෙන් Recordings බලන්න පුළුවන් 👍`),

  S('six_months', [
    'ඇත්තටම මාස හයෙන් ඒලෙවල් ගොඩදාගන්න පුළුවන්ද', 'මාස 6න් පුළුවන්ද', 'masa 6n pass venna puluwanda', 'masa hayen godadaganna puluwanda', '6 months enough',
    'is it possible in 6 months', 'මාස හයෙන් හරියනවද', 'syllabus eka iwara wenawada', 'full syllabus cover karanawada', 'theory cover karanawada',
  ], `ඔව් 👍 අපි Theory ආවරණය කරන්නේ කෙටි සටහන් වීඩියෝ (Short Note Videos) වලින්.
📝 ප්‍රශ්න පත්‍ර පන්තිය Live – එක් විෂයකට ප්‍රශ්න පත්‍ර 24ක් (විෂයන් 3ට ප්‍රශ්න පත්‍ර 72ක්)
ප්‍රශ්න පත්‍ර කරන්නේ පාඩම් අනුවයි – කලින් සතියේ කෙටි සටහන් වීඩියෝවලට අදාළවයි.

ඉතින් ඔයාට Theory, Revision සහ Paper class ඔක්කොම ආවරණය වෙනවා ✅`),

  S('recordings', [
    'පන්තිවලට අදාළ Recording ලැබෙනවද', 'recordings ලැබෙනවද', 'recording thiyenawada', 'recordings denawada', 'live yanna bari unoth', 'පන්තියට එන්න බැරි උනොත්', 'can i watch later',
    'video balanna puluwanda', 'recordings kochchara kal', 'class miss unoth', 'pasuwa balanna puluwanda',
  ], `ඔව් 👍
• ප්‍රශ්න පත්‍ර පන්තිවලට අදාළව Recordings ලැබෙනවා
• කෙටි සටහන් වීඩියෝවලට අදාළව Tute සහ Recordings ලැබෙනවා
සියල්ලම App එක හරහා පිළිවෙලට ලැබෙනවා 📱 Recordings අවුරුද්දක් නැවත නැවත බලන්න පුළුවන්.`),

  S('medium', [
    'මාධ්‍ය මොකක්ද', 'english medium thiyenawada', 'ඉංග්‍රීසි මාධ්‍ය තියෙනවද', 'tamil medium', 'sinhala medium da', 'medium', 'english medium', 'දෙමළ මාධ්‍ය',
  ], '🗣️ දැනට පාඨමාලාව ආරම්භ කරලා තියෙන්නේ *සිංහල මාධ්‍යයෙන්* විතරයි.'),

  S('live_zoom', [
    'live class', 'zoom da', 'online da', 'panthi online da', 'physical class thiyenawada', 'අපිට එන්න ඕනද', 'gedara idan karanna puluwanda', 'class ekata enna onada',
    'කොහෙද පන්ති තියෙන්නේ', 'location eka', 'anywhere',
  ], '💻 Live පන්ති Zoom හරහා පවත්වනවා. ඕනෑම තැනක ඉඳන් පහසුවෙන් ඉගෙන ගන්න පුළුවන් 👍 Recordings App එකෙන් බලන්නත් පුළුවන්.'),

  S('app_quiz', [
    'app එක තියෙනවද', 'app eka', 'mobile app', 'app eken balanna puluwanda', 'lesi iskole app', 'mcq', 'quiz', 'mcq practice', 'smart quiz',
  ], '📱 ඔව්! ඉගැන්වීම් කටයුතු කරන්නේ *Lesi Iskole App* එක හරහා – පාඩම්, Recordings, Smart Quiz (MCQ practice) ඔක්කොම App එකේ තියෙනවා.'),

  S('free_extras', [
    'සම්මන්ත්‍රණ', 'seminar', 'free seminars', 'ප්‍රශ්න පත්‍ර කට්ටලය', 'free paper pack', 'paper set eka', 'nomile papers', 'papers gedarata enawada', 'tutes ලැබෙනවද',
    'tute denawada', 'whatsapp group', 'notes denawada',
  ], '🎁 නොමිලේ ලැබෙන දේ:\n• අමාරු පාඩම් සඳහා සම්මන්ත්‍රණ මාලාවක්\n• සම්පූර්ණ ප්‍රශ්න පත්‍ර කට්ටලයක් නිවසටම\n• WhatsApp Group එකෙන් Tutes සහ අමතර ඉගෙනුම් ද්‍රව්‍ය'),
];

// The whole corrected script as text (shown in Admin → Script; edit + save to rebuild the answers).
export const SCRIPT_TEXT = `ලේසි ඉස්කෝලේ A/L Commerce Script

Flow (bot asks in this order)
1. ඔයා 1st shy කරන කෙනෙක්ද, 2nd shy කරන කෙනෙක්ද, 3rd shy කරන කෙනෙක්ද?
2. හරි, ඔයා උසස් පෙළට කරන විෂයන් මොනවද?
3. ඉල්ලන විෂයන් පමණක් පෙන්වා මාසික ගාස්තුව කියන්න → ඔයාට අපේ වැඩසටහන ගැන දැනගන්න කැමතිද?
4. ඔව් → වැඩසටහන ගැන (2nd / 3rd shy නම්: මාස හයෙන් A/L Commerce ගොඩ දාගන්න පුළුවන්)
5. නම සහ දුරකථන අංකය → ස්තුති පණිවිඩය + වීඩියෝ

Prices
BS, Econ, Accounting විෂයන් තුනක් සඳහා මාසිකව රු. 1250/=
BS, Econ, Accounting විෂයන් තුනෙන් දෙකක් සඳහා මාසිකව රු. 1000/=
BS, Econ, Accounting විෂයන් තුනෙන් එකක් සඳහා මාසිකව රු. 500/=
BS, Econ, Accounting විෂයන් තුනක් සඳහා මාස හයකටම රු. 7500/=
BS, Econ, Accounting විෂයන් තුනෙන් දෙකක් සඳහා මාස හයකටම රු. 6000/=
BS, Econ, Accounting විෂයන් තුනෙන් එකක් සඳහා මාස හයකටම රු. 5000/=

Question and answers
H1. A/L Commerce පන්ති ගැන විස්තර දැනගන්න කැමතියි
B. ඔයා 1st shy කරන කෙනෙක්ද, 2nd shy කරන කෙනෙක්ද, 3rd shy කරන කෙනෙක්ද?
H2. Full payment eka kiyada ethkot
B. ඔයාට ඕනේ විෂයන් මොනවද? Econ, Accounting, BS විෂයන් තුනටම මාස 6ටම රු. 7500/=
H4. Kohomada sambanda wenne
B. සම්බන්ධ වීමට අවශ්‍ය විස්තර Call එකකින් ලබා දෙන්නම්. නම, දුරකථන අංකය සහ ඔයාට අවශ්‍ය විෂයන් එවන්න
H6. ICT විෂය තියෙනවාද
B. ICT විෂය මේ පාඨමාලාවේ නැහැ. Business Studies, Econ, Accounting. ඔයාට මේ විෂයන් තුනෙන් ඕනෑම විෂය ගණනක් ලබාගන්න පුළුවන්
H7. Bio nadda
B. දැනට A/L Commerce – BS, Econ, Accounting විතරයි තියෙන්නේ
H9. Mula idala padam kiyala denawada
B. ඔව්, සම්පූර්ණ විෂය නිර්දේශයම මුල ඉඳන් සරලව Cover කරගන්න පුළුවන්
H11. Miss mt tham tute set eka hamune nane
B. 0704800060 මේ දුරකථන අංකයට Call එකක් ගන්න, විස්තර ලබා දෙයි
H12. Masetma subject 3t 1500ida
B. Business Studies, Econ, Accounting විෂයන් තුනටම මාසයකට රු. 1250/=. ඔයාට පන්තියට සම්බන්ධ වෙන්න අවශ්‍යද?
H13. Masen maset payment karnn puluwanda?
B. මාස හයේ ගාස්තුව එකවර ගෙවන්න ඕනේ. මාස හයටම විෂයන් තුනටම 7500යි. අවුරුද්දක් අපි Recordings බලන්න දෙනවා
H14. Miss mulu payment ekama 18000i neda
B. නැහැ. Econ, Accounting, BS විෂයන් තුනටම මාස හයටම 7500/=. මාසෙන් මාසෙට වෙන වෙනම ගෙවන්න අවශ්‍ය නැහැ
H16. Mt lesi iskole gena details tikk oni
B. ඔබේ නම, දුරකථන අංකය ලබා දෙන්න පුළුවන්ද? Call එකකින් විස්තර ලබා දෙන්නම්
H18. මම ජොබ් එකක් කරන කෙනෙක්
B. ඕනෑම කෙනෙකුට මෙම පාඨමාලාව හරහා මාස හයෙන් A/L ගොඩ දාන්න පුළුවන්. Econ, Accounting, BS විෂයන් තුනෙන් ඔබට අවශ්‍ය විෂය කුමක්ද?

Details
ඔබට Business Studies (BS), Economics (Econ), Accounting යන විෂයන් තුනම මාස හයක පාඨමාලාවක් හරහා ඉගෙන ගන්න පුළුවන්. දැනට ආරම්භ කරලා තියෙන්නේ සිංහල මාධ්‍යයෙන් විතරයි.
අපේ ගුරුවරු: BS – මාධව ධනංජය සර්, Econ – අශෝක මුණසිංහ සර්, Accounting – දීප්ති චතුරංග සර්.
පන්ති: Econ – අඟහරුවාදා, BS – බ්‍රහස්පතින්දා, Accounting – සිකුරාදා, රාත්‍රී 7.30 – 10.30.
`;
