import type {
  AITriageResult,
  ClarifierCheckResult,
  ClarifierQA,
  ReceivingTeam,
  SensitivityType,
  TicketCategory,
  TicketPriority,
} from '../types';

const HINGLISH_MARKERS = [
  'hai',
  'hain',
  'nahi',
  'nhi',
  'kya',
  'kar',
  'karo',
  'raha',
  'rahe',
  'rahi',
  'mein',
  'me',
  'ko',
  'se',
  'bhi',
  'abhi',
  'kal',
  'aaj',
  'raat',
  'subah',
  'pareshan',
  'kharab',
  'chal',
  'band',
  'paani',
  'bijli',
  'khana',
  'meri',
  'mera',
  'mere',
  'dost',
  'kamra',
  'batao',
  'chahiye',
  'bahut',
  'zyada',
  'dikkat',
  'samasya',
  'madad',
  'paata',
  'pata',
  'chakkar',
  'hosh',
  'senior',
  'log',
  'theek',
  'hua',
  'hoga',
];

export function detectLanguageStyle(text: string): 'hinglish' | 'english' | 'hindi' {
  if (/[\u0900-\u097F]/.test(text)) {
    return 'hindi';
  }
  const lower = text.toLowerCase();
  const words = lower.split(/[^a-z0-9]+/).filter(Boolean);
  let hits = 0;
  for (const w of words) {
    if (HINGLISH_MARKERS.includes(w)) {
      hits += 1;
    }
  }
  return hits >= 2 ? 'hinglish' : 'english';
}

export function detectSensitivityLocal(text: string): SensitivityType {
  const lower = text.toLowerCase();

  // Medical emergency (highest immediate physical danger)
  const medicalPatterns = [
    /\b(faint|fainted|unconscious|bleeding|seizure|ambulance|emergency|breathless|chest pain|fracture|collapse|collapsed|overdose)\b/,
    /chakkar\s+aa\s+rahe/,
    /hosh\s+(nahi|nhi)/,
    /behosh/,
    /saans\s+(nahi|nhi|lene)/,
    /khoon\s+(beh|nikal)/,
    /hospital\s+le/,
  ];
  if (medicalPatterns.some((rx) => rx.test(lower))) {
    return 'medical_emergency';
  }

  // Ragging
  const raggingPatterns = [
    /\b(ragging|fresher|freshers|seniors?\s+(bully|force|threat|harass|torture|beat|rag))\b/,
    /senior\s+log/,
    /raat\s+ko\s+room\s+me.*pareshan/,
    /intro\s+(lene|ke\s+naam)/,
    /senior.*pareshan\s+karte/,
    /murg[ae]\s+bana/,
  ];
  if (raggingPatterns.some((rx) => rx.test(lower))) {
    return 'ragging';
  }

  // Mental health distress
  const mentalHealthPatterns = [
    /\b(suicid|self.?harm|kill\s+myself|end\s+my\s+life|want\s+to\s+die|hopeless|panic\s+attack|depress|breakdown|cant\s+take\s+it|can't\s+go\s+on)\b/,
    /ab\s+aur\s+nahi\s+ho\s+paata/,
    /ab\s+aur\s+nhi\s+ho\s+pata/,
    /jeene\s+ka\s+man\s+(nahi|nhi)/,
    /mar\s+jaana|marne\s+ka/,
    /kuch\s+samajh\s+nahi\s+aa\s+raha.*akela/,
    /bahut\s+akela\s+lag/,
  ];
  if (mentalHealthPatterns.some((rx) => rx.test(lower))) {
    return 'mental_health_distress';
  }

  // Harassment
  const harassmentPatterns = [
    /\b(harass|harassment|stalking|stalk|molest|abuse|abusing|groped|inappropriate|threatening|blackmail|assault|unsafe\s+with)\b/,
    /chhed|chedkhani|badtameezi|gandi\s+baat|dhamki/,
    /pichha\s+kar\s+raha/,
  ];
  if (harassmentPatterns.some((rx) => rx.test(lower))) {
    return 'harassment';
  }

  return 'none';
}

const CATEGORY_KEYWORDS: Record<TicketCategory, string[]> = {
  'Wi-Fi/Network': [
    'wifi',
    'wi-fi',
    'internet',
    'network',
    'lan',
    'ethernet',
    'router',
    'hotspot',
    'slow net',
    'net nahi',
    'net nhi',
    'disconnect',
    'portal login',
    'eduroam',
  ],
  Hostel: [
    'hostel',
    'room',
    'kamra',
    'warden',
    'water',
    'paani',
    'pani',
    'geyser',
    'washroom',
    'bathroom',
    'toilet',
    'bed',
    'mattress',
    'lock',
    'door',
    'window',
    'leakage',
    'seepage',
    'block',
    'wing',
    'laundry',
    'pest',
  ],
  'Accounts/Fees': [
    'fee',
    'fees',
    'payment',
    'upi',
    'refund',
    'receipt',
    'challan',
    'scholarship',
    'account',
    'accounts',
    'bank',
    'transaction',
    'deducted',
    'kat gaye',
    'paise',
    'tuition',
    'fine',
    'dues',
  ],
  Labs: [
    'lab',
    'laboratory',
    'computer',
    'pc',
    'system',
    'workstation',
    'projector',
    'oscilloscope',
    'microscope',
    'software',
    'matlab',
    'compiler',
    'keyboard',
    'mouse',
    'server',
    'printer',
  ],
  Exams: [
    'exam',
    'exams',
    'hall ticket',
    'admit card',
    'marks',
    'grade',
    'cgpa',
    'sgpa',
    'result',
    'revaluation',
    'recheck',
    'attendance',
    'paper',
    'midsem',
    'endsem',
    'quiz',
    'timetable',
  ],
  'Mess/Food': [
    'mess',
    'food',
    'khana',
    'canteen',
    'dinner',
    'lunch',
    'breakfast',
    'chai',
    'milk',
    'roti',
    'dal',
    'stale',
    'hygiene',
    'insect',
    'menu',
    'plate',
  ],
  'Electrical/Maintenance': [
    'ac',
    'air conditioner',
    'fan',
    'pankha',
    'light',
    'bulb',
    'tube',
    'switch',
    'socket',
    'power',
    'bijli',
    'blackout',
    'short circuit',
    'spark',
    'lift',
    'elevator',
    'plumbing',
    'tap',
    'pipe',
    'cooler',
  ],
  Library: [
    'library',
    'book',
    'kitab',
    'issue',
    'return',
    'reading room',
    'journal',
    'borrow',
    'librarian',
    'id card scan',
  ],
  Transport: [
    'bus',
    'shuttle',
    'transport',
    'cab',
    'route',
    'driver',
    'gate pass',
    'parking',
    'cycle',
    'van',
  ],
  Other: [],
};

export function inferCategoryLocal(text: string): TicketCategory {
  const lower = text.toLowerCase();
  let bestCat: TicketCategory = 'Other';
  let bestScore = 0;

  (Object.keys(CATEGORY_KEYWORDS) as TicketCategory[]).forEach((cat) => {
    if (cat === 'Other') return;
    let score = 0;
    for (const kw of CATEGORY_KEYWORDS[cat]) {
      if (lower.includes(kw)) {
        score += kw.includes(' ') ? 2 : 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestCat = cat;
    }
  });

  return bestCat;
}

function teamForCategory(cat: TicketCategory): ReceivingTeam {
  switch (cat) {
    case 'Wi-Fi/Network':
      return 'Network & IT Ops';
    case 'Hostel':
      return 'Hostel Maintenance & Warden';
    case 'Accounts/Fees':
      return 'Accounts & Finance Office';
    case 'Labs':
      return 'Lab Systems & Technical Cell';
    case 'Exams':
      return 'Examination Controller Cell';
    case 'Mess/Food':
      return 'Mess & Catering Committee';
    case 'Electrical/Maintenance':
      return 'Electrical & Civil Works';
    case 'Library':
      return 'Central Library Desk';
    case 'Transport':
      return 'Campus Transport Office';
    default:
      return 'General Administration';
  }
}

export function checkClarificationLocal(
  message: string,
  history: ClarifierQA[] = []
): ClarifierCheckResult {
  const combined = [message, ...history.map((h) => h.answer)].join(' ');
  const lower = combined.toLowerCase();
  const lang = detectLanguageStyle(message);
  const sensitivity = detectSensitivityLocal(combined);

  // Sensitive cases NEVER wait for clarification
  if (sensitivity !== 'none') {
    return {
      handoffReady: true,
      missingFields: [],
      nextQuestion: null,
      quickReplies: [],
      languageStyle: lang,
      sensitivity,
      engine: 'offline',
    };
  }

  if (history.length >= 3) {
    return {
      handoffReady: true,
      missingFields: [],
      nextQuestion: null,
      quickReplies: [],
      languageStyle: lang,
      sensitivity: 'none',
      engine: 'offline',
    };
  }

  const category = inferCategoryLocal(combined);
  const hasLocation =
    /\b(block|bh|gh|hostel|room|floor|wing|lab|hall|auditorium|library|canteen|mess|gate|building|ground|acad|classroom|lect|lt-?\d+|[a-z]-?\d{2,4}|room\s*\d+)\b/i.test(
      lower
    );
  const hasDuration =
    /\b(since|from|yesterday|today|morning|night|evening|days?|hours?|weeks?|kal|aaj|subah|raat|din|ghante|hafte|abhi)\b/i.test(
      lower
    );
  const hasDevice =
    /\b(laptop|phone|mobile|android|iphone|mac|macbook|windows|ubuntu|linux|pc|desktop|ipad|all\s+devices)\b/i.test(
      lower
    );
  const hasSystemNo = /\b(pc|system|node|seat|desk|station|machine)\s*#?-?\d+/i.test(lower) || /\b\d{1,3}\b/.test(lower);
  const hasStudentIdOrTxn =
    /\b(20\d{2}[a-z]{1,4}\d+|roll|id|utr|txn|transaction|upi|receipt|sem|semester|tuition|hostel\s+fee|mess\s+fee)\b/i.test(
      lower
    );

  const missing: string[] = [];

  if (category === 'Hostel' || category === 'Electrical/Maintenance') {
    if (!hasLocation) missing.push('location');
    if (!hasDuration) missing.push('duration');
  } else if (category === 'Wi-Fi/Network') {
    if (!hasLocation) missing.push('location');
    if (!hasDevice) missing.push('device');
  } else if (category === 'Labs') {
    if (!hasLocation) missing.push('lab_name');
    if (!hasSystemNo) missing.push('system_no');
  } else if (category === 'Accounts/Fees') {
    if (!hasStudentIdOrTxn) missing.push('payment_detail');
  } else if (category === 'Mess/Food') {
    if (!/\b(mess|bh|gh|north|south|central|breakfast|lunch|dinner|snacks)\b/i.test(lower)) {
      missing.push('mess_meal');
    }
  } else if (category === 'Exams') {
    if (!/\b(cs|ec|me|ce|ee|bt|ma|ph|midsem|endsem|quiz|course|subject|admit|hall|marks|grade)\b/i.test(lower)) {
      missing.push('exam_course');
    }
  } else if (category === 'Other') {
    if (combined.trim().split(/\s+/).length < 6) {
      missing.push('more_detail');
    }
  }

  if (missing.length === 0) {
    return {
      handoffReady: true,
      missingFields: [],
      nextQuestion: null,
      quickReplies: [],
      languageStyle: lang,
      sensitivity: 'none',
      engine: 'offline',
    };
  }

  const first = missing[0];
  let nextQuestion = '';
  let quickReplies: string[] = [];

  if (first === 'location') {
    nextQuestion =
      lang === 'hinglish'
        ? 'Yeh problem kis hostel block / room number ya jagah par aa rahi hai?'
        : 'Which hostel block, room number, or campus building is this in?';
    quickReplies =
      category === 'Wi-Fi/Network'
        ? ['Hostel Block B, Room 204', 'Central Library 2nd Floor', 'Academic Block LT-3']
        : ['Hostel Block B, Room 204', 'Hostel Block G, Room 112', 'Academic Block Wing A'];
  } else if (first === 'duration') {
    nextQuestion =
      lang === 'hinglish'
        ? 'Yeh dikkat kab se ho rahi hai? (kal se, 3 din se, ya aaj subah se?)'
        : 'Since when has this issue been happening?';
    quickReplies =
      lang === 'hinglish'
        ? ['Aaj subah se', 'Kal raat se', '3+ din se', 'Abhi just shuru hua']
        : ['Since this morning', 'Since yesterday', 'Over 3 days', 'Just started'];
  } else if (first === 'device') {
    nextQuestion =
      lang === 'hinglish'
        ? 'Kis device par issue aa raha hai — laptop, phone, ya sabhi devices par?'
        : 'Which device is affected — laptop, phone, or all devices in that area?';
    quickReplies =
      lang === 'hinglish'
        ? ['Mere laptop par', 'Phone aur laptop dono par', 'Pure floor ke sabhi devices']
        : ['Laptop only', 'Phone and laptop', 'All devices on this floor'];
  } else if (first === 'lab_name') {
    nextQuestion =
      lang === 'hinglish'
        ? 'Kaunsi lab mein yeh issue hai? (jaise CSE Lab 2 ya Electronics Lab)'
        : 'Which laboratory name/room is this issue located in?';
    quickReplies = ['CSE Programming Lab 2', 'Electronics & VLSI Lab', 'CAD / Graphics Lab'];
  } else if (first === 'system_no') {
    nextQuestion =
      lang === 'hinglish'
        ? 'Kis system number ya seat par problem hai?'
        : 'What is the system number or workstation ID?';
    quickReplies = ['System #14', 'System #08', 'Projector / Main podium'];
  } else if (first === 'payment_detail') {
    nextQuestion =
      lang === 'hinglish'
        ? 'Apna Roll/Student ID aur kaunsi fee/payment hai woh bata do please.'
        : 'Please share your Student ID and which fee or transaction is affected.';
    quickReplies = ['Semester Tuition Fee (UPI)', 'Hostel & Mess Fee', 'Scholarship Refund'];
  } else if (first === 'mess_meal') {
    nextQuestion =
      lang === 'hinglish'
        ? 'Kaunse mess hall aur kis meal (breakfast/lunch/dinner) ki baat hai?'
        : 'Which mess hall and which meal (breakfast, lunch, or dinner) is this about?';
    quickReplies = ['North Mess · Dinner', 'South Mess · Lunch', 'Girls Hostel Mess · Breakfast'];
  } else if (first === 'exam_course') {
    nextQuestion =
      lang === 'hinglish'
        ? 'Kis exam ya course code ke baare mein query hai?'
        : 'Which exam session or course code does this refer to?';
    quickReplies = ['Mid-Sem Exam · CS301', 'End-Sem Hall Ticket', 'Lab Practical Schedule'];
  } else {
    nextQuestion =
      lang === 'hinglish'
        ? 'Thoda detail mein batao — exact jagah aur kya help chahiye?'
        : 'Could you share the exact location and what action you need?';
    quickReplies = ['Near Academic Block', 'Inside Hostel Campus', 'Urgent assistance needed'];
  }

  return {
    handoffReady: false,
    missingFields: missing,
    nextQuestion,
    quickReplies,
    languageStyle: lang,
    sensitivity: 'none',
    engine: 'offline',
  };
}

export function buildReceivingSteps(
  category: TicketCategory,
  team: ReceivingTeam,
  sensitivity: SensitivityType,
  locationHint: string
): string[] {
  if (sensitivity === 'medical_emergency') {
    return [
      'Dispatch campus ambulance / medical responder immediately to student location.',
      'Confirm consciousness, vitals, and coordinate with 112 or nearest hospital.',
      'Notify Proctor on duty and emergency family contact if hospital transfer occurs.',
      'Log medical handoff timestamp and update Welfare Desk case timeline.',
    ];
  }
  if (sensitivity === 'ragging' || sensitivity === 'harassment') {
    return [
      'Ensure student safety first; relocate or offer safe hostel/proctor room if needed.',
      'Assign two Anti-Ragging Committee members for confidential intake within 2 hours.',
      'Preserve CCTV / entry-exit logs for the reported block and time window.',
      'Record statement privately and update case status without exposing complainant identity.',
    ];
  }
  if (sensitivity === 'mental_health_distress') {
    return [
      'Initiate empathetic, confidential outreach from on-duty Campus Counsellor within 30 mins.',
      'Verify immediate safety and offer private in-person or Tele-MANAS assisted session.',
      'Coordinate optional academic/attendance relief discreetly if requested by student.',
      'Schedule 48-hour follow-up check-in and document private Welfare notes.',
    ];
  }

  switch (category) {
    case 'Electrical/Maintenance':
      return [
        `Inspect electrical/cooling unit at ${locationHint || 'reported location'} with safety multimeter.`,
        'Check MCB trip, capacitor, compressor, or wiring fault and isolate hazard if any.',
        'Repair or swap faulty component and test sustained operation for 10 minutes.',
        'Reply with work completion note so student can confirm resolution.',
      ];
    case 'Wi-Fi/Network':
      return [
        `Verify access point uptime and DHCP lease pool at ${locationHint || 'reported zone'}.`,
        'Check MAC authentication/captive portal status for the affected device.',
        'Reset AP radio or patch switch port if packet loss exceeds 5%.',
        'Ask student to reconnect and verify speed before closing.',
      ];
    case 'Hostel':
      return [
        `Send hostel maintenance supervisor to ${locationHint || 'student block/room'}.`,
        'Inspect reported plumbing/hardware/sanitation fault and bring spare kit.',
        'Complete repair or arrange temporary room utility workaround if parts take >24h.',
        'Log completion in Hostel register and notify student for confirmation.',
      ];
    case 'Accounts/Fees':
      return [
        'Pull payment gateway / bank reconciliation ledger for the student ID.',
        'Verify duplicate debit or pending status against ERP fee receipt.',
        'Trigger fee receipt sync or initiate refund voucher within 2 working days.',
        'Send clear UTR/reference update to student.',
      ];
    case 'Labs':
      return [
        `Inspect the flagged workstation/equipment in ${locationHint || 'the lab'}.`,
        'Run hardware diagnostics or reinstall required lab toolchain/license.',
        'Tag defective unit if hardware replacement is needed and assign backup seat.',
        'Confirm lab readiness with course TA and student.',
      ];
    case 'Mess/Food':
      return [
        'Inspect food batch, kitchen hygiene log, and storage temperature immediately.',
        'Speak with Mess supervisor and replace compromised batch if found.',
        'Record quality check report with Mess Committee representative.',
        'Share corrective action taken with student.',
      ];
    case 'Exams':
      return [
        'Cross-check student roll number against Examination Controller portal.',
        'Resolve hall ticket / seating / marks discrepancy with department coordinator.',
        'Issue updated admit card or revised notification prior to exam slot.',
        'Confirm update to student with reference number.',
      ];
    default:
      return [
        `Review full student request and clarifier details assigned to ${team}.`,
        'Contact student if on-site access or verification is needed.',
        'Execute resolution and attach concise action summary.',
        'Mark resolved to trigger student close-the-loop confirmation.',
      ];
  }
}

export function triageComplaintLocal(
  message: string,
  clarifierLog: ClarifierQA[] = []
): AITriageResult {
  const combined = [message, ...clarifierLog.map((c) => `${c.question} ${c.answer}`)].join(' ');
  const lower = combined.toLowerCase();
  const sensitivity = detectSensitivityLocal(combined);
  const lang = detectLanguageStyle(message);

  if (sensitivity !== 'none') {
    const team: ReceivingTeam =
      sensitivity === 'medical_emergency'
        ? 'Proctor / Medical Officer'
        : sensitivity === 'mental_health_distress'
        ? 'Counsellor'
        : 'Anti-Ragging Committee';

    const summaryMap: Record<Exclude<SensitivityType, 'none'>, string> = {
      medical_emergency: 'Urgent medical emergency reported on campus requiring immediate response.',
      ragging: 'Confidential ragging complaint involving seniors reported; routed directly to Welfare Desk.',
      harassment: 'Confidential harassment safety report routed directly to Anti-Ragging / Proctor Committee.',
      mental_health_distress: 'Student experiencing emotional distress; immediate confidential Counsellor outreach needed.',
    };

    const whyMap: Record<Exclude<SensitivityType, 'none'>, string> = {
      medical_emergency: 'Detected acute physical distress/unconsciousness cues; bypassed queue as Critical.',
      ragging: 'Detected senior-junior intimidation/ragging markers; masked identity for Welfare Desk.',
      harassment: 'Detected harassment/safety threat keywords; routed confidentially at Critical priority.',
      mental_health_distress: 'Detected severe emotional overwhelm/distress phrases; prioritized for Counsellor support.',
    };

    const translation =
      lang === 'english'
        ? message
        : sensitivity === 'ragging'
        ? 'Senior students are coming to the hostel room at night and harassing/troubling us.'
        : sensitivity === 'medical_emergency'
        ? 'My friend is feeling dizzy and has lost consciousness — immediate medical help needed.'
        : sensitivity === 'mental_health_distress'
        ? 'I am feeling overwhelmed and unable to cope anymore; requesting urgent support.'
        : `Translated report: ${message}`;

    return {
      category: 'Other',
      priority: 'Critical',
      suggestedTeam: team,
      nextAction: `Immediate confidential Welfare Desk intervention by ${team}.`,
      summary: summaryMap[sensitivity],
      englishTranslation: translation,
      handoffDraft: `CONFIDENTIAL CRITICAL CASE (${sensitivity.replace(/_/g, ' ')}). Bypassed general helpdesk. Immediate welfare response required.`,
      receivingTeamSteps: buildReceivingSteps('Other', team, sensitivity, ''),
      confidence: 0.94,
      sensitivity,
      why: whyMap[sensitivity],
      engine: 'offline',
    };
  }

  const category = inferCategoryLocal(combined);
  const suggestedTeam = teamForCategory(category);

  let priority: TicketPriority = 'Medium';
  if (
    /\b(spark|shock|short circuit|smoke|fire|leakage|flood|lock|trapped|exam tomorrow|today|urgent|immediately|no water|bilkul paani nahi|all hostel|entire floor|deducted twice)\b/i.test(
      lower
    )
  ) {
    priority = 'High';
  }
  if (/\b(severe|critical|broken glass|ceiling falling|gas smell|unusable)\b/i.test(lower)) {
    priority = 'Critical';
  }
  if (/\b(suggestion|request|minor|slow|broken chair|bulb|library timing)\b/i.test(lower) && priority === 'Medium') {
    priority = 'Low';
  }

  const locMatch = combined.match(/(block\s*[a-z0-9-]+|room\s*[a-z0-9-]+|lab\s*[a-z0-9-]+|library|mess|hostel\s*[a-z0-9-]+)/i);
  const locationHint = locMatch ? locMatch[0] : 'reported campus location';

  const englishTranslation =
    lang === 'english'
      ? message.trim()
      : translateHinglishHint(message, category, locationHint);

  const summary = `${category} issue at ${locationHint} requiring ${suggestedTeam} attention.`;

  return {
    category,
    priority,
    suggestedTeam,
    nextAction: `Assign to ${suggestedTeam} with verified location and symptom context.`,
    summary,
    englishTranslation,
    handoffDraft: `Please inspect and resolve ${category.toLowerCase()} issue (${locationHint}). Student note: "${englishTranslation}".`,
    receivingTeamSteps: buildReceivingSteps(category, suggestedTeam, 'none', locationHint),
    confidence: 0.86,
    sensitivity: 'none',
    why: `Matched ${category} domain signals${priority === 'High' || priority === 'Critical' ? ' and urgency indicators' : ''} in ${lang} text.`,
    engine: 'offline',
  };
}

function translateHinglishHint(
  original: string,
  category: TicketCategory,
  locationHint: string
): string {
  const lower = original.toLowerCase();
  if (lower.includes('ac') && (lower.includes('kharab') || lower.includes('nahi'))) {
    return `Air conditioner is not working properly (${locationHint}).`;
  }
  if ((lower.includes('wifi') || lower.includes('net')) && (lower.includes('nahi') || lower.includes('slow'))) {
    return `Wi-Fi / internet connectivity is down or very slow at ${locationHint}.`;
  }
  if (lower.includes('paani') || lower.includes('pani')) {
    return `Water supply / cooler issue reported at ${locationHint}.`;
  }
  if (lower.includes('khana') || lower.includes('mess')) {
    return `Mess food quality or hygiene complaint reported (${locationHint}).`;
  }
  if (lower.includes('fee') || lower.includes('paise')) {
    return `Fee payment / accounts reconciliation issue reported by student.`;
  }
  return `Student reports a ${category.toLowerCase()} issue (${original.trim()}).`;
}

// === ADD-ON MODULES A, B, C, D LOCAL ENGINE HELPERS ===

export function redactIdentifyingPhrases(text: string): string {
  let out = text;
  // Redact explicit honorific + name patterns and known demo faculty/staff names
  const namePatterns = [
    /\b(Prof\.?|Professor|Dr\.?|Mr\.?|Ms\.?|Mrs\.?)\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?/g,
    /\b(Mehta|Iyer|Rao|Meghna|Aman|Sara|Singh|Sharma|Verma|Nair|Kulkarni)\b/gi,
    /\b(CSE|ECE|Mechanical|Hostel\s*Block\s*[A-Z]|Lab\s*\d+)\s*(HOD|Dean|Warden)\b/gi,
  ];
  for (const rx of namePatterns) {
    out = out.replace(rx, '[name hidden]');
  }
  return out;
}

export function detectWizardIntentSwitchLocal(
  text: string,
  userRole: 'student' | 'faculty' | 'staff' | 'welfare' | 'security'
): {
  suggestedFlow: 'safety_harassment' | 'faculty_staff_concern' | 'faculty_harassment_unfair' | null;
  promptMessage: string | null;
} {
  const lower = text.toLowerCase();
  const sens = detectSensitivityLocal(text);

  if (
    sens === 'harassment' ||
    sens === 'ragging' ||
    /\b(follow|stalking|eve\s*teas|unsafe|chhed|gandi|touch|inappropriate|threat|women\s*safety|raat\s*ko\s*pichha)\b/i.test(
      lower
    )
  ) {
    return {
      suggestedFlow: userRole === 'faculty' ? 'faculty_harassment_unfair' : 'safety_harassment',
      promptMessage:
        'Lagta hai ye safety ya harassment ka mamla hai. Safe flow me chalein? (Identity shielded rahegi)',
    };
  }

  if (
    userRole === 'student' &&
    /\b(prof|professor|sir|madam|ma'am|faculty|teacher|hod|ta|lab\s*incharge|invigilator)\b/i.test(lower) &&
    /\b(unfair|bias|threat|marks\s*kat|targeted|harass|misbehave|chilla|partial|dhamki)\b/i.test(lower)
  ) {
    return {
      suggestedFlow: 'faculty_staff_concern',
      promptMessage:
        'Lagta hai ye faculty ya staff member se juda mamla hai. Confidential Welfare flow me chalein?',
    };
  }

  return { suggestedFlow: null, promptMessage: null };
}

export function analyzeSafetyIntakeLocal(
  message: string,
  params: {
    locationRoom: string;
    incidentDate: string;
    startTime: string;
    endTime: string;
    approximateTime: boolean;
    witnesses: string;
    safeRightNow: boolean;
    hasPhoto: boolean;
    hasPriorReports: boolean;
  }
): {
  harassmentType: string;
  urgency: 'Immediate' | 'High' | 'Standard';
  missingDetails: string[];
  evidenceChecklist: {
    timeWindowGiven: boolean;
    placeGiven: boolean;
    witnessesNoted: boolean;
    photoOrScreenshot: boolean;
    priorReportsFound: boolean;
  };
  evidenceStrength: 'Needs more details' | 'Some supporting details' | 'Well-supported';
  engine: 'offline';
} {
  const lower = message.toLowerCase();

  let harassmentType = 'Campus Safety / Harassment Concern';
  if (/\b(online|whatsapp|instagram|photo|chat|dm|screenshot|cyber|morph)\b/i.test(lower)) {
    harassmentType = 'Online / Cyber Harassment';
  } else if (/\b(follow|stalk|pichha|outside|corridor|gate|parking)\b/i.test(lower)) {
    harassmentType = 'Stalking / Following';
  } else if (/\b(touch|grab|physical|assault|blocked\s*way)\b/i.test(lower)) {
    harassmentType = 'Physical Boundary / Safety Violation';
  } else if (/\b(hostel|room|raat|night|senior)\b/i.test(lower)) {
    harassmentType = 'Hostel / Late-night Intimidation';
  } else if (/\b(comment|verbal|catcall|remark|badtameezi)\b/i.test(lower)) {
    harassmentType = 'Verbal Harassment';
  }

  const urgency: 'Immediate' | 'High' | 'Standard' = !params.safeRightNow
    ? 'Immediate'
    : /\b(today|now|abhi|just|follow|threat|danger|dhamki)\b/i.test(lower)
    ? 'High'
    : 'Standard';

  const placeGiven =
    Boolean(params.locationRoom.trim()) &&
    params.locationRoom.trim().toLowerCase() !== 'not sure';
  const timeWindowGiven =
    Boolean(params.incidentDate.trim()) &&
    Boolean(params.startTime.trim()) &&
    params.startTime.trim().toLowerCase() !== 'not sure';
  const witnessesNoted =
    Boolean(params.witnesses.trim()) &&
    !/^(no|none|nahi|not sure|idk)$/i.test(params.witnesses.trim());

  const missingDetails: string[] = [];
  if (!placeGiven) missingDetails.push('Exact building or room');
  if (!timeWindowGiven) missingDetails.push('Approximate date and time window');
  if (!witnessesNoted) missingDetails.push('Witness details (if anyone was nearby)');
  if (!params.hasPhoto) missingDetails.push('Optional photo or screenshot if available');

  const score =
    (placeGiven ? 1 : 0) +
    (timeWindowGiven ? 1 : 0) +
    (witnessesNoted ? 1 : 0) +
    (params.hasPhoto ? 1 : 0) +
    (params.hasPriorReports ? 1 : 0);

  const evidenceStrength: 'Needs more details' | 'Some supporting details' | 'Well-supported' =
    score >= 3 ? 'Well-supported' : score >= 2 ? 'Some supporting details' : 'Needs more details';

  return {
    harassmentType,
    urgency,
    missingDetails,
    evidenceChecklist: {
      timeWindowGiven,
      placeGiven,
      witnessesNoted,
      photoOrScreenshot: params.hasPhoto,
      priorReportsFound: params.hasPriorReports,
    },
    evidenceStrength,
    engine: 'offline',
  };
}

export function localPhotoCheckUnavailable(): {
  status: 'unavailable';
  summaryNote: string;
  engine: 'offline';
} {
  return {
    status: 'unavailable',
    summaryNote: 'Photo AI check unavailable, flagged for manual review',
    engine: 'offline',
  };
}

export function localPhotoCheckPending(): {
  status: 'pending';
  summaryNote: string;
  engine: 'offline';
} {
  return {
    status: 'pending',
    summaryNote: 'Pending check — photo saved offline and will be checked when online',
    engine: 'offline',
  };
}
