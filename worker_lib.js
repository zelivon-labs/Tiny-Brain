// Pure helpers for worker.js: entity extraction, country scoping, fact guardrails, a small
// Wikipedia summary cache and the completion post-processor. No Cloudflare APIs here, so the
// logic can be unit-tested with plain Node (tests/worker_lib.test.mjs).

// ---------------------------------------------------------------- Wikipedia entity extraction

const LEAD_RE = /^(?:please\s+)?(?:can you\s+|could you\s+)?(?:tell(?:\s+me)?(?:\s+about)?|give(?:\s+me)?|list(?:\s+out)?|name|show(?:\s+me)?|check(?:\s+out)?|explain|describe|summari[sz]e|what\s+(?:is|are|was|were)|who\s+(?:is|was|are)|write(?:\s+about)?)\s+/i;
const COUNT_LEAD_RE = /^(?:(?:all\s+)?(?:the\s+)?\d+\s+)?(?:things?|facts?|points?|lines?|details?|info(?:rmation)?)\s+(?:about|on|for|regarding)\s+/i;

// ---------------------------------------------------------------- edge typo normalisation

// Common misspellings of Indian names and terms, mapped to their proper spelling (with capitals, since
// the result is used as a Wikipedia search term). Mirrors part of src/autocorrect.py COMMON_TYPOS.
const EDGE_TYPOS = {
  adhar: "Aadhaar", aadhar: "Aadhaar", adhaar: "Aadhaar", digilockr: "DigiLocker", digilocer: "DigiLocker",
  uidia: "UIDAI", cpgram: "CPGRAMS", gujrat: "Gujarat", gujarath: "Gujarat", maharastra: "Maharashtra",
  maharashtr: "Maharashtra", maharshtra: "Maharashtra", maharashra: "Maharashtra", bengluru: "Bengaluru",
  banglore: "Bengaluru", bangaluru: "Bengaluru", bengalore: "Bengaluru", bengalru: "Bengaluru",
  hydrabad: "Hyderabad", hyderbad: "Hyderabad", chenai: "Chennai", chinnai: "Chennai", kolkatta: "Kolkata",
  mumbay: "Mumbai", delih: "Delhi", dehli: "Delhi", odissa: "Odisha", orrisa: "Odisha",
  bhubneswar: "Bhubaneswar", bhubaneshwar: "Bhubaneswar", karnatka: "Karnataka", kerela: "Kerala",
  rajastan: "Rajasthan", rajsthan: "Rajasthan", telengana: "Telangana", telanagana: "Telangana",
  chattisgarh: "Chhattisgarh", chhatisgarh: "Chhattisgarh", jharkand: "Jharkhand", uttrakhand: "Uttarakhand",
  utterakhand: "Uttarakhand", meghalya: "Meghalaya", mizorum: "Mizoram", ahemdabad: "Ahmedabad",
  ahmdabad: "Ahmedabad", ambedker: "Ambedkar", ambedakar: "Ambedkar", rabindranth: "Rabindranath",
  ramanjuan: "Ramanujan", vivekanad: "Vivekananda", chandrayan: "Chandrayaan", constituton: "Constitution",
  consitution: "Constitution", goverment: "Government", govrnment: "Government",
  parliment: "Parliament", parlament: "Parliament", presedent: "President", presidant: "President",
  minster: "Minister", governer: "Governor", govenor: "Governor", supreem: "Supreme", supream: "Supreme",
  artifical: "Artificial", intlligence: "Intelligence", intellegence: "Intelligence", inteligence: "Intelligence",
  histroy: "History", geograpy: "Geography", thimgs: "things",
};

// Names that must never be changed, even if a future typo entry looked like them.
const EDGE_PROTECTED = new Set(("india bharat china japan nepal bhutan pakistan bangladesh myanmar maldives oman " +
  "iran iraq peru chad mali niger togo cuba fiji laos odisha orissa gujarat kerala bengaluru bangalore mumbai " +
  "delhi kolkata chennai hyderabad gandhi nehru ambedkar bose tagore kalam raman ramanujan aryabhata modi murmu " +
  "patnaik majhi kohli tendulkar aadhaar isro drdo rbi sebi upsc ncert cbse jee neet gate bns bnss upi bhim gst").split(" "));

// Spans left exactly as typed: code, quoted text, URLs, web and e-mail addresses.
const EDGE_SKIP_RE = /`[^`]*`|"[^"\n]*"|(?:https?|ftp):\/\/\S+|www\.\S+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+|\b[\w-]+(?:\.[\w-]+)*\.(?:gov|nic|com|org|net|edu|ac|co|io|ai|in)\b\S*/gi;

/** Fixes common misspellings of Indian names and terms ("adhar" -> "Aadhaar", "gujrat" -> "Gujarat"),
 *  leaving protected names, code, quoted text, URLs and identifiers (snake_case, file.py) untouched. */
export function normalizeEdgeTypos(prompt) {
  const text = String(prompt || "");
  const fix = (segment) => segment.replace(/[A-Za-z]+/g, (word, offset, whole) => {
    const before = whole[offset - 1] || "";
    const after = whole[offset + word.length] || "";
    const after2 = whole[offset + word.length + 1] || "";
    if (/[\w@#$\/\\]/.test(before) || /[\w@#$\/\\]/.test(after)) return word;  // part of an identifier
    if (/[.-]/.test(after) && /[A-Za-z0-9]/.test(after2)) return word;        // file.py, dotted.name
    const low = word.toLowerCase();
    if (EDGE_PROTECTED.has(low) || !Object.prototype.hasOwnProperty.call(EDGE_TYPOS, low)) return word;
    const right = EDGE_TYPOS[low];
    return /^[a-z]/.test(right) && /^[A-Z]/.test(word) ? right[0].toUpperCase() + right.slice(1) : right;
  });
  let out = "";
  let last = 0;
  for (const m of text.matchAll(EDGE_SKIP_RE)) {
    out += fix(text.slice(last, m.index)) + m[0];
    last = m.index + m[0].length;
  }
  return out + fix(text.slice(last));
}

export function cleanWikiSearchTerm(text) {
  let q = normalizeEdgeTypos(String(text || ""))
    .replace(/\b(?:this|our)\s+country\b/gi, "India")
    .replace(/\bthimgs\b/gi, "things")
    .trim();
  q = q.replace(LEAD_RE, "").replace(COUNT_LEAD_RE, "").replace(/^(?:about|on|regarding)\s+/i, "")
    .replace(/[?.!]+$/, "").trim();
  return q.slice(0, 100);
}

const ENTITY_ALIASES = {
  usa: "United States", "u.s.a": "United States", "u.s": "United States", us: "United States",
  america: "United States", "united states of america": "United States", uk: "United Kingdom",
  "u.k": "United Kingdom", uae: "United Arab Emirates", prc: "China", ussr: "Soviet Union",
};

function tidyEntity(raw) {
  let e = String(raw || "")
    .replace(/^(?:the|a|an)\s+/i, "")
    .replace(/[?.!,;:]+$/g, "")
    .replace(/\s+(?:in\s+detail|briefly|simply|please|now)$/i, "")
    .trim();
  const alias = ENTITY_ALIASES[e.toLowerCase().replace(/\.$/, "")];
  if (alias) e = alias;
  return e.length >= 2 && e.length <= 60 ? e : "";
}

function splitAnd(text) {
  return String(text).split(/\s*,\s*(?:and\s+)?|\s+and\s+|\s*&\s*/i).map(tidyEntity).filter(Boolean);
}

// Personal attributes asked about a person or office holder: "age of", "dob", "wife of", ...
const ATTR = "(?:current\\s+)?(?:age|dob|d\\.o\\.b|date\\s+of\\s+birth|birth\\s*(?:day|date|place)|height|wife|husband|spouse|children|education|qualification|salary|net\\s+worth|full\\s+name|real\\s+name|biography|bio|party|tenure|term)";
const ATTR_LEAD_RE = new RegExp("^(?:" + ATTR + ")(?:\\s*(?:,|and|&)\\s*" + ATTR + ")*\\s+(?:of|for)\\s+", "i");
const ATTR_TAIL_RE = new RegExp("(?:\\s*(?:,|and|&|with|plus)\\s*(?:his\\s+|her\\s+|their\\s+|the\\s+)?" + ATTR + ")+\\s*$", "i");
const OFFICE_ABBR = [
  [/\bpm\b/gi, "Prime Minister"], [/\bcm\b/gi, "Chief Minister"], [/\bvp\b/gi, "Vice President"],
  [/\bcji\b/gi, "Chief Justice of India"], [/\brbi\s+governor\b/gi, "Governor of the Reserve Bank of India"],
];
const OFFICE_RE = /^(?:the\s+)?(prime\s+minister|president|vice\s+president|chief\s+minister|governor|chief\s+justice|speaker|home\s+minister|finance\s+minister|defence\s+minister|external\s+affairs\s+minister)\s+of\s+(?:the\s+)?([a-z][a-z .&-]{1,40})$/i;
const OFFICE_FLIP_RE = /^(?:the\s+)?([a-z][a-z .&-]{1,30}?)(?:'s|n)?\s+(prime\s+minister|president|vice\s+president|chief\s+minister|governor|chief\s+justice)$/i;

const titleCase = (s) => s.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\bOf\b/g, "of").replace(/\bThe\b/g, "the");

/** "age of pm of india and dob" -> "Prime Minister of India"; null when the term names no office. */
export function resolveOfficeTitle(term) {
  let t = String(term || "").trim().replace(/[?.!]+$/, "");
  t = t.replace(ATTR_LEAD_RE, "").replace(ATTR_TAIL_RE, "").trim();
  t = t.replace(/^(?:the\s+)?(?:current|present|incumbent|new)\s+/i, "");
  for (const [re, full] of OFFICE_ABBR) t = t.replace(re, full);
  let m = t.match(OFFICE_RE);
  if (m) {
    const place = tidyEntity(m[2]) || m[2];
    if (/^(?:china|united states|india)$/i.test(place) || place.split(/\s+/).length <= 4) {
      return `${titleCase(m[1])} of ${/united states/i.test(place) ? "the United States" : titleCase(place)}`;
    }
  }
  m = t.match(OFFICE_FLIP_RE); // "india pm", "indian prime minister"
  if (m) {
    const place = m[1].replace(/^indian?$/i, "India");
    return `${titleCase(m[2])} of ${titleCase(place)}`;
  }
  return null;
}

/** Up to `max` Wikipedia search terms for a question; comparisons and "X and Y" give several. */
export function extractEntities(prompt, max = 3) {
  const term = cleanWikiSearchTerm(prompt);
  if (!term) return [];
  const office = resolveOfficeTitle(term);
  if (office) return [office];
  const uniq = (list) => {
    const seen = new Set();
    return list.filter((x) => { const k = x.toLowerCase(); if (!x || seen.has(k)) return false; seen.add(k); return true; }).slice(0, max);
  };
  let m = term.match(/^(?:the\s+)?(?:differences?|similarit(?:y|ies)|comparison)\s+(?:between|of)\s+(.+)$/i);
  if (m) return uniq(splitAnd(m[1]));
  m = term.match(/^compare\s+(.+?)\s+(?:and|with|to|vs\.?|versus)\s+(.+)$/i);
  if (m) return uniq([tidyEntity(m[1]), ...splitAnd(m[2])]);
  m = term.match(/^(.+?)\s+(?:vs\.?|versus)\s+(.+)$/i);
  if (m) return uniq([tidyEntity(m[1]), ...splitAnd(m[2])]);
  // "states and cities of China and USA", "population of India, China and Japan"
  m = term.match(/^(.+?)\s+(?:of|in|for|across|between)\s+(.+\s+(?:and|&)\s+.+)$/i);
  if (m) {
    const parts = splitAnd(m[2]);
    if (parts.length >= 2 && parts.every((p) => p.split(/\s+/).length <= 4)) return uniq(parts);
  }
  // "China and USA", "India, Japan and Korea"
  if (/\s+(?:and|&)\s+|,/.test(term) && term.split(/\s+/).length <= 8) {
    const parts = splitAnd(term);
    if (parts.length >= 2 && parts.every((p) => p.split(/\s+/).length <= 4)) return uniq(parts);
  }
  return uniq([term.replace(/^(?:the|a|an)\s+/i, "")]);
}

// ---------------------------------------------------------------- Wikipedia summary cache

export const WIKI_CACHE_MAX = 150;
export const WIKI_CACHE_TTL_MS = 30 * 60 * 1000;

/** Small LRU-ish cache: Map keeps insertion order, so the first key is the oldest. */
export class SummaryCache {
  constructor(max = WIKI_CACHE_MAX, ttlMs = WIKI_CACHE_TTL_MS) {
    this.max = max;
    this.ttlMs = ttlMs;
    this.map = new Map();
  }
  get(key, now = Date.now()) {
    const k = String(key || "").toLowerCase();
    const hit = this.map.get(k);
    if (!hit) return undefined;
    if (now - hit.at > this.ttlMs) { this.map.delete(k); return undefined; }
    this.map.delete(k); // refresh recency
    this.map.set(k, hit);
    return hit.value;
  }
  set(key, value, now = Date.now()) {
    const k = String(key || "").toLowerCase();
    this.map.delete(k);
    this.map.set(k, { value, at: now });
    while (this.map.size > this.max) this.map.delete(this.map.keys().next().value);
  }
  get size() { return this.map.size; }
}

// ---------------------------------------------------------------- country scoping

const COUNTRY_NAMES = [
  "United States", "United Kingdom", "United Arab Emirates", "Saudi Arabia", "South Korea", "North Korea",
  "South Africa", "New Zealand", "Sri Lanka", "China", "Japan", "Russia", "Germany", "France", "Italy", "Spain",
  "Canada", "Australia", "Brazil", "Mexico", "Argentina", "Pakistan", "Bangladesh", "Nepal", "Bhutan",
  "Myanmar", "Afghanistan", "Iran", "Iraq", "Israel", "Turkey", "Egypt", "Nigeria", "Kenya", "Indonesia",
  "Malaysia", "Singapore", "Thailand", "Vietnam", "Philippines", "Ukraine", "Poland", "Netherlands", "Sweden",
  "Norway", "Switzerland", "Portugal", "Greece", "Qatar", "Oman", "Kuwait", "Maldives", "Taiwan", "Korea",
  "England", "Europe",
];
const COUNTRY_RE = new RegExp(
  "\\b(?:" + COUNTRY_NAMES.map((c) => c.replace(/ /g, "\\s+")).join("|") +
  "|usa|u\\.s\\.a?\\.?|us(?=\\s+(?:states?|cities|president|government|economy|army|dollar))|uk|uae|america|american|chinese|japanese|british|russian|german|french)\\b",
  "i"
);
const INDIA_RE = /\b(?:india|indian|bharat|gov(?:ernment)?\s+of\s+india|goi|rupees?|inr|delhi|mumbai|kolkata|chennai|bengaluru)\b/i;

/** "india" (default), or "foreign" when the user asks only about other countries. */
export function countryScope(prompt) {
  const t = String(prompt || "");
  if (INDIA_RE.test(t)) return "india";
  return COUNTRY_RE.test(t) ? "foreign" : "india";
}

export const INDIA_FIRST_RULE =
  "2. INDIA-FIRST & GOVERNMENT OF INDIA STANDARD: When the question concerns India, or does not name a country, answer from the Indian context and follow Government of India (GoI) laws, ministries, helplines and official .gov.in / .nic.in portals, with INR, metric units and IST as defaults. Never cite US defaults or US-only resources (no 911, 988, FDA, CDC, IRS, FBI, SEC, US law, USD) unless the user asks about another country.";

export const FOREIGN_SCOPE_RULE =
  "2. COUNTRY SCOPE: The user is asking specifically about another country or countries. Answer only for the countries asked, using their own official facts and units. Do NOT add an India section, Indian helplines or INR conversions unless the user asks for a comparison with India.";

const ADMIN_RE = /\b(?:states?|union\s+territor(?:y|ies)|provinces?|autonomous\s+regions?|municipalit(?:y|ies)|sars?|special\s+administrative|districts?|counties|cities|capitals?|regions?|administrative|divisions?|how\s+many)\b/i;

export const FACT_GUARDRAILS =
  "FACT GUARDRAILS (current administrative facts, never contradict): India has exactly 28 States and 8 Union Territories since 2019; Jammu and Kashmir and Ladakh are Union Territories, NOT states. " +
  "China has 22 mainland provinces (the PRC also claims Taiwan as a 23rd), 5 Autonomous Regions (Guangxi, Inner Mongolia, Ningxia, Tibet/Xizang, Xinjiang), 4 Municipalities (Beijing, Shanghai, Tianjin, Chongqing) and 2 Special Administrative Regions (Hong Kong, Macau). " +
  "The USA has 50 States plus Washington, D.C., a federal district that is not a state.";

/** The guardrail line is added only when the question touches administrative or geographic facts. */
export function needsFactGuardrails(prompt) {
  const t = String(prompt || "");
  return ADMIN_RE.test(t) || /\b(?:india|china|usa|united\s+states|america)\b/i.test(t);
}

// ---------------------------------------------------------------- prompt efficiency

const REFERENCE_RE = /\b(?:it|its|this|that|these|those|them|they|their|previous|above|earlier|same|again|continue|more|also|another|else|last\s+(?:answer|one)|you\s+said|follow[\s-]?up)\b/i;
const STANDALONE_RE = /^(?:what|who|where|when|which|how\s+(?:many|much|big|old|far|tall|long)|list|name|give|tell|show|check|explain|describe|define|write|summari[sz]e|compare|difference|states|cities|capital|population|history)\b/i;

/** True for a self-contained encyclopedic/list question: earlier turns would only add tokens and drift. */
export function isStandaloneQuery(prompt) {
  const t = String(prompt || "").trim();
  if (t.split(/\s+/).length < 3) return false;
  if (REFERENCE_RE.test(t)) return false;
  return STANDALONE_RE.test(t) || /\b(?:states|cities|provinces|countries|capitals|facts|list)\b/i.test(t);
}

const COUNTRY_GLOBAL_RE = new RegExp(COUNTRY_RE.source, "gi");
const INDIA_GLOBAL_RE = new RegExp(INDIA_RE.source, "gi");
const CANON = { usa: "united states", "u.s": "united states", "u.s.a": "united states", america: "united states",
  american: "united states", us: "united states", uk: "united kingdom", british: "united kingdom", england: "united kingdom",
  uae: "united arab emirates", chinese: "china", japanese: "japan", russian: "russia", german: "germany",
  french: "france", indian: "india", bharat: "india", delhi: "india", mumbai: "india", kolkata: "india",
  chennai: "india", bengaluru: "india", rupee: "india", rupees: "india", inr: "india", goi: "india" };

/** Normalised country names mentioned in a text ("USA" and "American" both become "united states"). */
export function mentionedCountries(text) {
  const s = String(text || "");
  const out = new Set();
  for (const re of [COUNTRY_GLOBAL_RE, INDIA_GLOBAL_RE]) {
    re.lastIndex = 0;
    for (const m of s.matchAll(re)) {
      const k = m[0].toLowerCase().replace(/\s+/g, " ").replace(/\.$/, "");
      out.add(CANON[k] || (/government of india|gov of india/.test(k) ? "india" : k));
    }
  }
  return out;
}

const CHAIN_HEAD = 2;
const CHAIN_TAIL = 6;

/**
 * The earlier turns worth sending with this question.
 * Same-bucket follow-ups keep a compact chain (first 2 anchor turns + last 6 turns), even when they
 * start with "list..." or "explain..." and have no pronoun. The chain is dropped only for an explicit
 * topic shift: the question names a country that neither the bucket name nor the chain mentions
 * (for example a health/India chain followed by "states and cities of China and USA").
 */
export function selectPriorTurns(prompt, history, bucketName = "") {
  const turns = Array.isArray(history)
    ? history
        .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
        .map((m) => ({ role: m.role, content: m.content.trim().slice(0, 1200) }))
    : [];
  if (!turns.length) return [];
  const chain = turns.length <= CHAIN_HEAD + CHAIN_TAIL ? turns : [...turns.slice(0, CHAIN_HEAD), ...turns.slice(-CHAIN_TAIL)];
  if (REFERENCE_RE.test(String(prompt || ""))) return chain; // "it", "that", "more", ...: clearly a follow-up
  const asked = mentionedCountries(prompt);
  if (asked.size) {
    const known = mentionedCountries(bucketName + " " + chain.map((m) => m.content).join(" "));
    const fresh = [...asked].filter((c) => !known.has(c));
    if (fresh.length) return [];
  }
  return chain;
}

/** System-prompt line that keeps same-bucket questions focused on the bucket's subject. */
export function bucketRule(bucketName) {
  const b = String(bucketName || "").replace(/["\n\r]/g, " ").trim().slice(0, 40);
  return b
    ? `ACTIVE BUCKET: "${b}". The user groups related chats in this bucket; treat questions as part of this bucket's subject and its earlier turns unless the user clearly changes topic.`
    : "";
}

// ---------------------------------------------------------------- simple mode and file requests

/** Extra rule for "Simple mode": short, jargon-free answers with everyday Indian examples. */
export function simpleModeRule(simple) {
  return simple === true
    ? "SIMPLE MODE (requested by the user): explain like a friendly teacher to a beginner. Use short sentences, everyday words and one familiar Indian-life analogy (such as cricket, trains, UPI payments or a kirana shop); explain any technical term the first time it appears; prefer 3-6 clear bullets; keep it under about 180 words unless the user asks for more."
    : "";
}

const CODE_FILE_LANGS = [
  [/\b(?:python|py)\b/i, "python", "py"], [/\b(?:javascript|js|node(?:\.?js)?)\b/i, "javascript", "js"],
  [/\b(?:typescript|ts)\b/i, "typescript", "ts"], [/\btsx\b/i, "tsx", "tsx"], [/\bjsx\b/i, "jsx", "jsx"],
  [/\bjava\b/i, "java", "java"], [/\b(?:kotlin|kt)\b/i, "kotlin", "kt"], [/\b(?:scala)\b/i, "scala", "scala"],
  [/\b(?:c\+\+|cpp)/i, "cpp", "cpp"], [/\b(?:c#|csharp)\b/i, "csharp", "cs"],
  [/\b(?:golang|go)\b/i, "go", "go"], [/\b(?:rust|rs)\b/i, "rust", "rs"],
  [/\bswift\b/i, "swift", "swift"], [/\bdart\b/i, "dart", "dart"], [/\b(?:ruby|rb)\b/i, "ruby", "rb"], [/\bphp\b/i, "php", "php"],
  [/\bsql\b/i, "sql", "sql"], [/\bhtml\b/i, "html", "html"], [/\bcss\b/i, "css", "css"], [/\bscss\b/i, "scss", "scss"],
  [/\b(?:xml)\b/i, "xml", "xml"], [/\bsvg\b/i, "svg", "svg"],
  [/\b(?:powershell|ps1)\b/i, "powershell", "ps1"], [/\b(?:batch|bat)\b/i, "batch", "bat"],
  [/\b(?:bash|shell|sh)\b/i, "bash", "sh"], [/\bjson\b/i, "json", "json"], [/\bya?ml\b/i, "yaml", "yml"],
  [/\btoml\b/i, "toml", "toml"], [/\b(?:latex|tex)\b/i, "latex", "tex"], [/\bc\b/i, "c", "c"],
];
const DOC_FORMATS = [
  [/\bpdf\b/i, "pdf"], [/\b(?:word|docx?)\b/i, "docx"], [/\b(?:excel|xlsx|xls|spreadsheet|sheet)\b/i, "xlsx"],
  [/\bcsv\b/i, "csv"], [/\b(?:markdown|md)\b/i, "md"],
];
const FILE_VERB_RE = /\b(?:make|create|generate|write|give|build|convert|export|save|download|prepare|turn|put|produce|draft)\b/i;
const FILE_NOUN_RE = /\b(?:file|files|document|doc|sheet|spreadsheet|workbook|script|program|module|format|version)\b/i;
const QUESTION_LEAD_RE = /^(?:what|why|how\s+(?:does|do|is|are)|when|who|explain|define|describe|difference)\b/i;
const FILENAME_RE = /\b[\w-]+\.(py|js|mjs|ts|tsx|jsx|java|kt|scala|cpp|c|h|cs|go|rs|swift|dart|rb|php|sql|html|css|scss|xml|svg|sh|ps1|bat|json|ya?ml|toml|tex|pdf|docx?|xlsx|csv|md)\b/i;

/**
 * What kind of file the user wants, or null:
 *   { kind: "code", lang, ext }     -> one complete fenced code block
 *   { kind: "table", format, ext }  -> Markdown table (Excel / CSV)
 *   { kind: "document", format, ext } -> headings, bullets and paragraphs (PDF / Word / Markdown)
 */
export function detectFileRequest(prompt) {
  const t = String(prompt || "").trim();
  if (!t) return null;
  const named = t.match(FILENAME_RE);
  const verb = FILE_VERB_RE.test(t);
  const asks = verb || named || (FILE_NOUN_RE.test(t) && !QUESTION_LEAD_RE.test(t));
  if (!asks) return null;
  if (QUESTION_LEAD_RE.test(t) && !verb && !named) return null;

  const ext = named ? named[1].toLowerCase().replace("yaml", "yml").replace(/^doc$/, "docx") : "";
  const docFromExt = { pdf: "pdf", docx: "docx", xlsx: "xlsx", csv: "csv", md: "md" }[ext];
  const docFormat = docFromExt || (FILE_NOUN_RE.test(t) || /\b(?:convert|export|turn)\b/i.test(t) || /\bin\s+\w+\s+format\b/i.test(t)
    || /\b(?:as|into|to|in)\s+(?:an?\s+)?(?:pdf|word|docx?|excel|xlsx|csv|markdown|md|spreadsheet)\b/i.test(t)
    ? (DOC_FORMATS.find(([re]) => re.test(t)) || [])[1] : undefined);
  if (docFormat) {
    return docFormat === "xlsx" || docFormat === "csv"
      ? { kind: "table", format: docFormat, ext: docFormat }
      : { kind: "document", format: docFormat, ext: docFormat };
  }
  const codeFromExt = CODE_FILE_LANGS.find(([, , e]) => e === ext);
  if (codeFromExt) return { kind: "code", lang: codeFromExt[1], ext: codeFromExt[2] };
  if (/\b(?:file|script|program)\b/i.test(t)) {
    const lang = CODE_FILE_LANGS.find(([re]) => re.test(t));
    if (lang) return { kind: "code", lang: lang[1], ext: lang[2] };
  }
  return null;
}

/** Always-on rule: Tiny Brains packages answers into files itself, so it never refuses to "make a file". */
export const FILE_ALWAYS_RULE =
  "FILES: The Tiny Brains app turns your answer into downloadable files (code files, PDF, Word, Excel, CSV, Markdown). Never say you cannot create, attach or convert a file; give the content and the app packages it.";

/** Specific output shape for a detected file request. */
export function fileRequestRule(prompt) {
  const req = detectFileRequest(prompt);
  if (!req) return "";
  if (req.kind === "code") {
    return `FILE REQUEST (.${req.ext}): Reply with one short sentence, then the COMPLETE runnable code in a single fenced block that starts with \`\`\`${req.lang}. Include imports and a small usage example; no placeholders and no second code block.`;
  }
  if (req.kind === "table") {
    return `FILE REQUEST (.${req.ext}): Put the data in one clean Markdown table (header row, | separators, no merged cells, one value per cell, units in the header). Add at most one short line before the table and nothing after it.`;
  }
  return `FILE REQUEST (.${req.ext}): Write export-ready content: a "# Title" heading, "##" section headings, short paragraphs and "-" bullet lists. No chatty preamble and no closing remarks.`;
}

/** Lower temperature for facts; a little more freedom for code. */
export function pickTemperature(codingAsk) {
  return codingAsk ? 0.25 : 0.15;
}

// ---------------------------------------------------------------- completion post-processor

export function cleanEdgeCompletion(text) {
  let out = String(text || "").replace(/\r\n?/g, "\n").trim();
  if (!out) return out;

  // 1. Robotic openers, even when the model ignores the prompt rules.
  out = out
    .replace(/^As an?\s+(?:AI|artificial intelligence)(?:\s+(?:language\s+)?model)?[^.!,\n]*[.!,]\s*/i, "")
    .replace(/^(?:Certainly|Sure|Absolutely|Of course|Great question|Good question)\b[^\n.!:]{0,240}?[.!:]+\s*/i, "")
    .replace(/^(?:Here\s+(?:is|are|'s)|Below\s+(?:is|are))\b[^\n:]{0,240}:\s*/i, "");

  // Clean prose chunks while leaving fenced code blocks untouched.
  const chunks = out.split(/(```[\s\S]*?```)/g);
  out = chunks.map((chunk, idx) => {
    if (idx % 2 === 1) return chunk;
    let p = chunk;
    // 2. A section title glued after a sentence and straight onto "1.": "...Uttarakhand.Major cities in China:1. Beijing"
    p = p.replace(/([.!?)])[ \t]*([A-Z][^.!?:\n]{1,80}:)[ \t]*\n?[ \t]*(1\.\s*)/g, "$1\n\n$2\n$3");
    // 3. "Title:1. First" or "Title: 1. First" -> title on its own line.
    p = p.replace(/:[ \t]*(1\.[ \t]+|1\.(?=[A-Z*]))/g, ":\n$1");
    // 4. Crushed numbered items.
    p = p.replace(/([.:!?)\]])[ \t]*(\d{1,3}\.)[ \t]+(?=[A-Z*\["'(])/g, "$1\n$2 ");
    p = p.replace(/([A-Za-z\)])(\d{1,3})\.(?:[ \t]+|(?=[A-Z]))(?=[A-Z*\["'(])/g, (m, pre, num, offset, whole) => {
      const n = parseInt(num, 10);
      const before = whole.slice(0, offset);
      return n >= 2 && new RegExp("(?:^|[^\\d.])" + (n - 1) + "\\.\\s").test(before) ? `${pre}\n${num}. ` : m;
    });
    // 4b. Glued bullet items and tightly packed bold lead-ins ("- **Label:**Detail").
    p = p.replace(/([.!?)\]])[ \t]*-\s+(\*\*[A-Za-z0-9])/g, "$1\n- $2");
    p = p.replace(/^([ \t]*[-*][ \t]+\*\*[^*\n:]{1,60}:\*\*)([A-Za-z0-9(\[])/gm, "$1 $2");
    // 4c. Ensure Markdown links are never trapped inside inline backticks or split by spaces inside (...).
    p = p.replace(/`\[([^\]`\n]+)\]\(\s*(https?:\/\/[^\s)`]+)\s*\)`/gi, "[$1]($2)");
    p = p.replace(/\[([^\]\n]+)\]\(\s+(https?:\/\/[^\s)]+?)\s+\)/gi, "[$1]($2)");
    // 5. Every list title that leads into "1." gets a blank line before it.
    p = p.replace(/([^\n])\n([^\n]{1,100}:)\n(1\.\s)/g, "$1\n\n$2\n$3");
    // 6. Glued Markdown headings get clean paragraph spacing before them.
    p = p.replace(/([.!?)\]:])[ \t]*(#{1,4}[ \t]+[A-Za-z0-9*])/g, "$1\n\n$2");
    return p;
  }).join("");

  // Strip accidental trailing Sources / References footer blocks when real content precedes them.
  const withoutFooter = out.replace(
    /\n{1,3}(?:#{1,4}[ \t]+|\*{1,2})?(?:Sources?|References?)(?:\s+for\s+[^\n:]{1,60})?\s*:?\*{0,2}[ \t]*\n[\s\S]*$/i,
    ""
  ).trim();
  if (withoutFooter.length >= 40) out = withoutFooter;

  // 7. Tidy whitespace.
  out = out.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (out && /^[a-z]/.test(out) && !/^https?:\/\//i.test(out)) out = out[0].toUpperCase() + out.slice(1);
  return out;
}

// ---------------------------------------------------------------- live Infobox & News RSS (0 API keys)

const FRESHNESS_RE = /\b(?:today(?:'s)?|latest|news|headlines?|current|currently|breaking|recent|recently|right\s+now|this\s+(?:week|month|year)|nowadays|202[5-9]|203\d|who\s+won|winner|election\s+results?|score|match|budget|price|pm|cm|chief\s+minister|prime\s+minister|president|governor|cji|chief\s+justice|ceo|weather|temperature|forecast|aqi|air\s+quality|exchange\s+rate|currency|usd|eur|gbp|jpy|aed|latest\s+version|release|arxiv|pubmed)\b/i;

export function isFreshnessQuery(prompt) {
  return FRESHNESS_RE.test(String(prompt || ""));
}

function cleanWikiMarkup(raw) {
  let s = String(raw || "");
  s = s.replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<ref\b[^>]*\/>/gi, " ")
    .replace(/<ref\b[^>]*>[\s\S]*?<\/ref>/gi, " ")
    .replace(/<br\s*\/?>/gi, ", ")
    .replace(/<[^>]+>/g, " ");
  // Unwrap date templates like {{start date|2024|06|12}} or {{birth date and age|1950|9|17}}
  s = s.replace(/\{\{(?:start|end|birth)[^|{}]*\|(\d{4})\|(\d{1,2})\|(\d{1,2})(?:\|[^{}]*)?\}\}/gi,
    (_, y, m, d) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  // Unwrap display wrappers {{nowrap|X}}, {{nobold|X}}, {{small|X}}, {{ubl|A|B}}
  for (let i = 0; i < 3; i++) {
    s = s.replace(/\{\{(?:nowrap|nobold|small|big|ubl|unbulleted list|plainlist|flatlist|hlist)\|([^{}]+)\}\}/gi,
      (_, inner) => inner.replace(/\|/g, ", "));
  }
  s = s.replace(/\{\{[^{}]*\}\}/g, " ")
    .replace(/\[\[(?:[^\]|]+\|)?([^\]]+)\]\]/g, "$1")
    .replace(/''+/g, "")
    .replace(/\s+/g, " ")
    .replace(/\s*,\s*,+/g, ", ")
    .replace(/^[,\s]+|[,\s]+$/g, "")
    .trim();
  return s;
}

const INFOBOX_LABELS = [
  ["incumbent", "Incumbent"],
  ["officeholder", "Officeholder"],
  ["leader_name", "Leader"],
  ["leader_name1", "Leader"],
  ["prime_minister", "Prime Minister"],
  ["president", "President"],
  ["chief_minister", "Chief Minister"],
  ["governor", "Governor"],
  ["ceo", "CEO"],
  ["chairman", "Chairman"],
  ["latest_release_version", "Latest release"],
  ["capital", "Capital"],
];

/** Extracts high-signal current facts ("Incumbent: Mohan Charan Majhi (since 12 June 2024)") from Wikipedia section=0 wikitext. */
export function parseWikiInfoboxFacts(wikitext) {
  const src = String(wikitext || "");
  if (!src) return "";
  const map = new Map();
  for (const line of src.split(/\r?\n/)) {
    const m = line.match(/^\s*\|\s*([a-z0-9_]+)\s*=\s*(.+)$/i);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const val = cleanWikiMarkup(m[2]);
    if (val) map.set(key, val);
  }
  const facts = [];
  const since = map.get("incumbent_since") || map.get("term_start") || map.get("officeholder_since") || "";
  for (const [key, label] of INFOBOX_LABELS) {
    const val = map.get(key);
    if (!val) continue;
    if ((key === "incumbent" || key === "officeholder") && since) {
      facts.push(`${label}: ${val} (since ${since})`);
    } else {
      facts.push(`${label}: ${val}`);
    }
  }
  return facts.slice(0, 4).join("; ");
}

function decodeXmlEntities(str) {
  return String(str || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Parses standard RSS 2.0 <item> entries cleanly without any external XML package. */
export function parseRssItems(xml, max = 6) {
  const src = String(xml || "");
  if (!src) return [];
  const out = [];
  for (const m of src.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    if (out.length >= max) break;
    const block = m[1];
    const titleRaw = (block.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "";
    const linkRaw = (block.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i) || [])[1] || "";
    const dateRaw = (block.match(/<pubDate\b[^>]*>([\s\S]*?)<\/pubDate>/i) || [])[1] || "";
    const sourceRaw = (block.match(/<source\b[^>]*>([\s\S]*?)<\/source>/i) || [])[1] || "";
    const title = decodeXmlEntities(titleRaw).slice(0, 180);
    const link = decodeXmlEntities(linkRaw);
    const pubDate = decodeXmlEntities(dateRaw).slice(0, 40);
    const source = decodeXmlEntities(sourceRaw).slice(0, 60);
    if (title) out.push({ title, link, pubDate, source });
  }
  return out;
}

/** Extracts a concise topic query for RSS search, or "" for broad/category top headlines. */
export function buildNewsSearchQuery(prompt) {
  const cleaned = cleanWikiSearchTerm(prompt)
    .replace(/\b(?:today(?:'s)?|latest|breaking|current|currently|recent|news|headlines?|updates?|right\s+now|please|in\s+india|of\s+india|world|global|international|tech|technology|science|business|sports?|the|a|an|about|on|for|of)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned || cleaned.length < 3) return "";
  return expandAcronymsForSearch(cleaned);
}

/** Public HTTP-200 zero-key RSS feeds grouped by global & India category. */
export const CATEGORY_RSS_FEEDS = {
  tech: [
    ["https://feeds.bbci.co.uk/news/technology/rss.xml", "BBC Technology"],
  ],
  science: [
    ["https://feeds.bbci.co.uk/news/science_and_environment/rss.xml", "BBC Science"],
    ["https://www.nasa.gov/rss/dyn/breaking_news.rss", "NASA"],
  ],
  business: [
    ["https://feeds.bbci.co.uk/news/business/rss.xml", "BBC Business"],
  ],
  sports: [
    ["https://feeds.bbci.co.uk/sport/rss.xml", "BBC Sport"],
  ],
  world: [
    ["https://feeds.bbci.co.uk/news/world/rss.xml", "BBC World News"],
  ],
  india: [
    ["https://feeds.bbci.co.uk/news/world/asia/india/rss.xml", "BBC News India"],
    ["https://www.thehindu.com/news/national/feeder/default.rss", "The Hindu"],
    ["https://timesofindia.indiatimes.com/rssfeedstopstories.cms", "Times of India"],
  ],
};

/** Maps a news query to its curated RSS category feed key. */
export function detectNewsCategory(prompt, scope = "india") {
  const t = String(prompt || "");
  if (/\b(?:tech|technology|ai|artificial\s+intelligence|software|cyber|startup|gadgets?|semiconductor)\b/i.test(t)) return "tech";
  if (/\b(?:science|scientific|space|nasa|isro|astronomy|climate|research|medicine|medical)\b/i.test(t)) return "science";
  if (/\b(?:business|economy|economic|market|markets|stocks?|sensex|nifty|rbi|inflation|finance|gdp|trade)\b/i.test(t)) return "business";
  if (/\b(?:sports?|cricket|ipl|bcci|football|fifa|tennis|olympics?|f1|match|tournament|world\s+cup)\b/i.test(t)) return "sports";
  if (scope === "foreign" || /\b(?:world|global|international|geopolitics|europe|asia|america|middle\s+east|un)\b/i.test(t)) return "world";
  return "india";
}

const WMO_CODES = {
  0: "Clear sky", 1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast",
  45: "Fog", 48: "Depositing rime fog",
  51: "Light drizzle", 53: "Moderate drizzle", 55: "Dense drizzle",
  61: "Slight rain", 63: "Moderate rain", 65: "Heavy rain",
  71: "Slight snow", 73: "Moderate snow", 75: "Heavy snow",
  80: "Slight rain showers", 81: "Moderate rain showers", 82: "Violent rain showers",
  95: "Thunderstorm", 96: "Thunderstorm with slight hail", 99: "Thunderstorm with heavy hail",
};

export function wmoWeatherDescription(code) {
  return WMO_CODES[Number(code)] || "Variable conditions";
}

export function formatPackageReleaseSummary({ ecosystem, name, version, publishedAt, summary, url }) {
  if (!name || !version) return "";
  const parts = [`${name} (${ecosystem}) latest version: ${version}`];
  if (publishedAt) parts.push(`released ${String(publishedAt).slice(0, 10)}`);
  if (summary) parts.push(String(summary).replace(/\s+/g, " ").trim().slice(0, 140));
  if (url) parts.push(`URL: ${url}`);
  return parts.join(" | ");
}

export function parsePubMedSummary(json, max = 3) {
  const res = json && json.result;
  if (!res || !Array.isArray(res.uids)) return [];
  const out = [];
  for (const uid of res.uids) {
    if (out.length >= max) break;
    const item = res[uid];
    if (!item || !item.title) continue;
    out.push({
      title: String(item.title).replace(/\s+/g, " ").trim().slice(0, 180),
      pubDate: String(item.pubdate || "").slice(0, 32),
      source: String(item.fulljournalname || item.source || "PubMed").slice(0, 80),
      link: `https://pubmed.ncbi.nlm.nih.gov/${uid}/`,
    });
  }
  return out;
}

export function formatWorldBankSummary(json, metricLabel) {
  const rows = Array.isArray(json) && Array.isArray(json[1]) ? json[1] : [];
  const row = rows.find((r) => r && r.value !== null && r.value !== undefined);
  if (!row) return "";
  const country = row.country && row.country.value ? row.country.value : "";
  const year = row.date || "";
  return `${country ? `${country} ` : ""}${metricLabel}: ${row.value} (${year}, World Bank)`;
}

import { isSafePublicUrl } from "./search_routers.js";

function expandAcronymsForSearch(text) {
  return String(text || "")
    .replace(/\bcm\b/gi, "Chief Minister")
    .replace(/\bpm\b/gi, "Prime Minister")
    .replace(/\bcji\b/gi, "Chief Justice of India")
    .replace(/\s+/g, " ")
    .trim();
}

const FLOWCHART_ASK_RE = /\b(?:flow\s*chart|flowchart|mermaid|process\s+diagram|workflow\s+(?:diagram|chart)|sequence\s+diagram|state\s+diagram|architecture\s+diagram|mind\s*map|draw\s+(?:a\s+)?(?:flow|chart|diagram)|make\s+(?:a\s+)?(?:flow\s*chart|flowchart|diagram)|create\s+(?:a\s+)?(?:flow\s*chart|flowchart|diagram)|visuali[sz]e\s+(?:this|the\s+process|it)|diagram\s+(?:for|of)\b)\b/i;

export function isFlowchartRequest(prompt) {
  return FLOWCHART_ASK_RE.test(String(prompt || ""));
}

/** Extracts the first safe public http(s) URL mentioned by the user (if any), guarded via search_routers.js. */
export function extractSafeUserUrl(prompt) {
  const m = String(prompt || "").match(/https?:\/\/[^\s<>()]+(?:\([^\s<>()]*\)[^\s<>()]*)*/i);
  if (!m) return null;
  let cand = m[0];
  while (cand.length && /[.,;:!?]/.test(cand.slice(-1))) cand = cand.slice(0, -1);
  if (cand.endsWith(")") && (cand.match(/\)/g) || []).length > (cand.match(/\(/g) || []).length) {
    cand = cand.slice(0, -1);
  }
  return isSafePublicUrl(cand);
}

/** Workers AI model tiers used by /ai-fallback to optimize latency and Neuron budget. */
export const EDGE_MODELS = Object.freeze({
  CODER: "@cf/qwen/qwen2.5-coder-32b-instruct",
  FLAGSHIP: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  FAST: "@cf/meta/llama-3.1-8b-instruct-fast",
});

const COMPLEX_PROMPT_RE = /\b(?:explain|compare|difference|derive|proof|architecture|design|essay|step\s+by\s+step|in\s+detail|analy[sz]e|why\s+does|how\s+does)\b/i;

/** Chooses primary/fallback Workers AI models based on coding, complexity, and live formatting needs. */
export function selectEdgeModels({
  codingAsk = false,
  wantFlowchart = false,
  wantResearch = false,
  userUrl = null,
  weatherCtx = null,
  currencyCtx = null,
  newsCtx = [],
  releaseCtx = null,
  statsCtx = null,
  priorTurns = [],
  cleanPrompt = "",
} = {}) {
  if (codingAsk) {
    return {
      primaryModel: EDGE_MODELS.CODER,
      fallbackModel: EDGE_MODELS.FLAGSHIP,
      tier: "coder",
    };
  }
  const hasTurnContext = Array.isArray(priorTurns) && priorTurns.length > 0;
  const hasHeavyAnalysis = Boolean(wantFlowchart || wantResearch || userUrl || hasTurnContext);
  const hasLiveFormattingTask = Boolean(
    weatherCtx || currencyCtx || releaseCtx || statsCtx || (Array.isArray(newsCtx) && newsCtx.length > 0)
  );
  const promptText = String(cleanPrompt || "").trim();
  const isSimpleShortLookup =
    !hasHeavyAnalysis &&
    promptText.length > 0 &&
    promptText.length <= 90 &&
    !COMPLEX_PROMPT_RE.test(promptText);

  if (!hasHeavyAnalysis && (hasLiveFormattingTask || isSimpleShortLookup)) {
    return {
      primaryModel: EDGE_MODELS.FAST,
      fallbackModel: EDGE_MODELS.FLAGSHIP,
      tier: "fast",
    };
  }
  return {
    primaryModel: EDGE_MODELS.FLAGSHIP,
    fallbackModel: EDGE_MODELS.FAST,
    tier: "flagship",
  };
}

function formatKeyValueTable(rawText) {
  const parts = String(rawText || "")
    .split(/\s*\|\s*|\s*;\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length < 2) return String(rawText || "").trim();
  const rows = [];
  for (const part of parts) {
    const colonIdx = part.indexOf(":");
    if (colonIdx > 0 && colonIdx < 36) {
      rows.push(`| ${part.slice(0, colonIdx).trim()} | ${part.slice(colonIdx + 1).trim()} |`);
    } else {
      rows.push(`| Detail | ${part} |`);
    }
  }
  return `| Metric | Value |\n| --- | --- |\n${rows.join("\n")}`;
}

/**
 * Formats a verified zero-LLM response purely from live fetched contexts when both
 * Workers AI models are unavailable. Returns null when only plain/ungrounded text
 * exists so ungrounded failures continue to surface HTTP 500 cleanly.
 */
export function buildDeterministicLiveFallback({
  weatherCtx = null,
  currencyCtx = null,
  releaseCtx = null,
  statsCtx = null,
  newsCtx = [],
  researchCtx = [],
  userPageCtx = null,
  wikiCtx = [],
} = {}) {
  const sections = [];
  if (weatherCtx) {
    sections.push(`## Live Weather\n\n${formatKeyValueTable(weatherCtx)}`);
  }
  if (currencyCtx) {
    sections.push(`## Live Exchange Rate\n\n${currencyCtx}`);
  }
  if (releaseCtx) {
    sections.push(`## Latest Release\n\n${releaseCtx}`);
  }
  if (statsCtx) {
    sections.push(`## Official Data\n\n${statsCtx}`);
  }
  if (Array.isArray(newsCtx) && newsCtx.length > 0) {
    const lines = newsCtx
      .slice(0, 6)
      .filter((item) => item && item.title)
      .map((item) => {
        const headline = item.link ? `[${item.title}](${item.link})` : item.title;
        return item.pubDate ? `- **${headline}** (${item.pubDate})` : `- **${headline}**`;
      });
    if (lines.length) sections.push(`## Latest Headlines\n\n${lines.join("\n")}`);
  }
  if (Array.isArray(researchCtx) && researchCtx.length > 0) {
    const papers = researchCtx
      .slice(0, 5)
      .filter((p) => p && p.title)
      .map((p, idx) => {
        const titleMd = p.link ? `[${p.title}](${p.link})` : p.title;
        const meta = [p.authors, p.published].filter(Boolean).join(" — ");
        return meta ? `${idx + 1}. **${titleMd}** (${meta})` : `${idx + 1}. **${titleMd}**`;
      });
    if (papers.length) sections.push(`## Recent Research\n\n${papers.join("\n")}`);
  }
  if (userPageCtx && userPageCtx.snippet) {
    const label = userPageCtx.title || userPageCtx.url || "Webpage";
    const linkLine = userPageCtx.url ? `[${label}](${userPageCtx.url})` : label;
    sections.push(`## Webpage Summary\n\n${linkLine}\n\n${userPageCtx.snippet}`);
  }
  const freshInfobox = Array.isArray(wikiCtx)
    ? wikiCtx.filter((c) => c && typeof c.extract === "string" && c.extract.startsWith("INFOBOX FACTS:"))
    : [];
  if (freshInfobox.length > 0) {
    const facts = freshInfobox.map((c) => {
      const cleaned = c.extract.replace(/^INFOBOX FACTS:\s*/, "").trim();
      const linkSuffix = c.url ? ` — [${c.title}](${c.url})` : "";
      return `- **${c.title}:** ${cleaned}${linkSuffix}`;
    });
    sections.push(`## Verified Reference\n\n${facts.join("\n")}`);
  }

  return sections.length ? cleanEdgeCompletion(sections.join("\n\n")) : null;
}
