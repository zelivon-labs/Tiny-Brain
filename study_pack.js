// Tiny Brains Zero-LLM Student Study Reference Pack
// Deterministic, instant, 0-Neuron lookup for:
//   1. All 118 IUPAC Periodic Table elements
//   2. Core Physics, Chemistry & Mathematics formulas (10th / 12th / Engineering)
//   3. Key Indian Constitutional Articles & Official GoI Citizen Helplines / Portals

const PERIODIC_RAW =
  "1|H|Hydrogen|1.008|Nonmetal|1\n" +
  "2|He|Helium|4.0026|Noble Gas|18\n" +
  "3|Li|Lithium|6.94|Alkali Metal|1\n" +
  "4|Be|Beryllium|9.0122|Alkaline Earth Metal|2\n" +
  "5|B|Boron|10.81|Metalloid|13\n" +
  "6|C|Carbon|12.011|Nonmetal|14\n" +
  "7|N|Nitrogen|14.007|Nonmetal|15\n" +
  "8|O|Oxygen|15.999|Nonmetal|16\n" +
  "9|F|Fluorine|18.998|Halogen|17\n" +
  "10|Ne|Neon|20.180|Noble Gas|18\n" +
  "11|Na|Sodium|22.990|Alkali Metal|1\n" +
  "12|Mg|Magnesium|24.305|Alkaline Earth Metal|2\n" +
  "13|Al|Aluminum|26.982|Post-Transition Metal|13\n" +
  "14|Si|Silicon|28.085|Metalloid|14\n" +
  "15|P|Phosphorus|30.974|Nonmetal|15\n" +
  "16|S|Sulfur|32.06|Nonmetal|16\n" +
  "17|Cl|Chlorine|35.45|Halogen|17\n" +
  "18|Ar|Argon|39.948|Noble Gas|18\n" +
  "19|K|Potassium|39.098|Alkali Metal|1\n" +
  "20|Ca|Calcium|40.078|Alkaline Earth Metal|2\n" +
  "21|Sc|Scandium|44.956|Transition Metal|3\n" +
  "22|Ti|Titanium|47.867|Transition Metal|4\n" +
  "23|V|Vanadium|50.942|Transition Metal|5\n" +
  "24|Cr|Chromium|51.996|Transition Metal|6\n" +
  "25|Mn|Manganese|54.938|Transition Metal|7\n" +
  "26|Fe|Iron|55.845|Transition Metal|8\n" +
  "27|Co|Cobalt|58.933|Transition Metal|9\n" +
  "28|Ni|Nickel|58.693|Transition Metal|10\n" +
  "29|Cu|Copper|63.546|Transition Metal|11\n" +
  "30|Zn|Zinc|65.38|Transition Metal|12\n" +
  "31|Ga|Gallium|69.723|Post-Transition Metal|13\n" +
  "32|Ge|Germanium|72.630|Metalloid|14\n" +
  "33|As|Arsenic|74.922|Metalloid|15\n" +
  "34|Se|Selenium|78.971|Nonmetal|16\n" +
  "35|Br|Bromine|79.904|Halogen|17\n" +
  "36|Kr|Krypton|83.798|Noble Gas|18\n" +
  "37|Rb|Rubidium|85.468|Alkali Metal|1\n" +
  "38|Sr|Strontium|87.62|Alkaline Earth Metal|2\n" +
  "39|Y|Yttrium|88.906|Transition Metal|3\n" +
  "40|Zr|Zirconium|91.224|Transition Metal|4\n" +
  "41|Nb|Niobium|92.906|Transition Metal|5\n" +
  "42|Mo|Molybdenum|95.95|Transition Metal|6\n" +
  "43|Tc|Technetium|98|Transition Metal|7\n" +
  "44|Ru|Ruthenium|101.07|Transition Metal|8\n" +
  "45|Rh|Rhodium|102.91|Transition Metal|9\n" +
  "46|Pd|Palladium|106.42|Transition Metal|10\n" +
  "47|Ag|Silver|107.87|Transition Metal|11\n" +
  "48|Cd|Cadmium|112.41|Transition Metal|12\n" +
  "49|In|Indium|114.82|Post-Transition Metal|13\n" +
  "50|Sn|Tin|118.71|Post-Transition Metal|14\n" +
  "51|Sb|Antimony|121.76|Metalloid|15\n" +
  "52|Te|Tellurium|127.60|Metalloid|16\n" +
  "53|I|Iodine|126.90|Halogen|17\n" +
  "54|Xe|Xenon|131.29|Noble Gas|18\n" +
  "55|Cs|Cesium|132.91|Alkali Metal|1\n" +
  "56|Ba|Barium|137.33|Alkaline Earth Metal|2\n" +
  "57|La|Lanthanum|138.91|Lanthanide|3\n" +
  "58|Ce|Cerium|140.12|Lanthanide|3\n" +
  "59|Pr|Praseodymium|140.91|Lanthanide|3\n" +
  "60|Nd|Neodymium|144.24|Lanthanide|3\n" +
  "61|Pm|Promethium|145|Lanthanide|3\n" +
  "62|Sm|Samarium|150.36|Lanthanide|3\n" +
  "63|Eu|Europium|151.96|Lanthanide|3\n" +
  "64|Gd|Gadolinium|157.25|Lanthanide|3\n" +
  "65|Tb|Terbium|158.93|Lanthanide|3\n" +
  "66|Dy|Dysprosium|162.50|Lanthanide|3\n" +
  "67|Ho|Holmium|164.93|Lanthanide|3\n" +
  "68|Er|Erbium|167.26|Lanthanide|3\n" +
  "69|Tm|Thulium|168.93|Lanthanide|3\n" +
  "70|Yb|Ytterbium|173.05|Lanthanide|3\n" +
  "71|Lu|Lutetium|174.97|Lanthanide|3\n" +
  "72|Hf|Hafnium|178.49|Transition Metal|4\n" +
  "73|Ta|Tantalum|180.95|Transition Metal|5\n" +
  "74|W|Tungsten|183.84|Transition Metal|6\n" +
  "75|Re|Rhenium|186.21|Transition Metal|7\n" +
  "76|Os|Osmium|190.23|Transition Metal|8\n" +
  "77|Ir|Iridium|192.22|Transition Metal|9\n" +
  "78|Pt|Platinum|195.08|Transition Metal|10\n" +
  "79|Au|Gold|196.97|Transition Metal|11\n" +
  "80|Hg|Mercury|200.59|Transition Metal|12\n" +
  "81|Tl|Thallium|204.38|Post-Transition Metal|13\n" +
  "82|Pb|Lead|207.2|Post-Transition Metal|14\n" +
  "83|Bi|Bismuth|208.98|Post-Transition Metal|15\n" +
  "84|Po|Polonium|209|Metalloid|16\n" +
  "85|At|Astatine|210|Halogen|17\n" +
  "86|Rn|Radon|222|Noble Gas|18\n" +
  "87|Fr|Francium|223|Alkali Metal|1\n" +
  "88|Ra|Radium|226|Alkaline Earth Metal|2\n" +
  "89|Ac|Actinium|227|Actinide|3\n" +
  "90|Th|Thorium|232.04|Actinide|3\n" +
  "91|Pa|Protactinium|231.04|Actinide|3\n" +
  "92|U|Uranium|238.03|Actinide|3\n" +
  "93|Np|Neptunium|237|Actinide|3\n" +
  "94|Pu|Plutonium|244|Actinide|3\n" +
  "95|Am|Americium|243|Actinide|3\n" +
  "96|Cm|Curium|247|Actinide|3\n" +
  "97|Bk|Berkelium|247|Actinide|3\n" +
  "98|Cf|Californium|251|Actinide|3\n" +
  "99|Es|Einsteinium|252|Actinide|3\n" +
  "100|Fm|Fermium|257|Actinide|3\n" +
  "101|Md|Mendelevium|258|Actinide|3\n" +
  "102|No|Nobelium|259|Actinide|3\n" +
  "103|Lr|Lawrencium|266|Actinide|3\n" +
  "104|Rf|Rutherfordium|267|Transition Metal|4\n" +
  "105|Db|Dubnium|268|Transition Metal|5\n" +
  "106|Sg|Seaborgium|269|Transition Metal|6\n" +
  "107|Bh|Bohrium|270|Transition Metal|7\n" +
  "108|Hs|Hassium|277|Transition Metal|8\n" +
  "109|Mt|Meitnerium|278|Transition Metal|9\n" +
  "110|Ds|Darmstadtium|281|Transition Metal|10\n" +
  "111|Rg|Roentgenium|282|Transition Metal|11\n" +
  "112|Cn|Copernicium|285|Transition Metal|12\n" +
  "113|Nh|Nihonium|286|Post-Transition Metal|13\n" +
  "114|Fl|Flerovium|289|Post-Transition Metal|14\n" +
  "115|Mc|Moscovium|290|Post-Transition Metal|15\n" +
  "116|Lv|Livermorium|293|Post-Transition Metal|16\n" +
  "117|Ts|Tennessine|294|Halogen|17\n" +
  "118|Og|Oganesson|294|Noble Gas|18";

const ELEMENTS_BY_NUM = new Map();
const ELEMENTS_BY_KEY = new Map();

for (const line of PERIODIC_RAW.split("\n")) {
  const [numStr, symbol, name, mass, category, group] = line.split("|");
  const item = Object.freeze({ number: Number(numStr), symbol, name, mass, category, group });
  ELEMENTS_BY_NUM.set(item.number, item);
  ELEMENTS_BY_KEY.set(symbol.toLowerCase(), item);
  ELEMENTS_BY_KEY.set(name.toLowerCase(), item);
}
ELEMENTS_BY_KEY.set("aluminium", ELEMENTS_BY_NUM.get(13));
ELEMENTS_BY_KEY.set("caesium", ELEMENTS_BY_NUM.get(55));
ELEMENTS_BY_KEY.set("sulphur", ELEMENTS_BY_NUM.get(16));

export const PERIODIC_ELEMENT_COUNT = ELEMENTS_BY_NUM.size;

const ELEMENT_QUERY_PATTERNS = [
  /^(?:what(?:'s|\s+is|\s+are)\s+(?:the\s+)?)?(?:atomic\s+numbers?|atomic\s+mass(?:es)?|atomic\s+weights?|chemical\s+symbols?|symbols?|valenc(?:y|ies)|groups?|categor(?:y|ies)|properties)\s+(?:of|for)\s+(?:element\s+)?([A-Za-z]+|\d{1,3})\s*\??$/i,
  /^(?:what(?:'s|\s+is)\s+)?element\s+(?:number\s+|#\s*)?(\d{1,3}|[A-Za-z]+)\s*\??$/i,
  /^(?:periodic\s+table(?:\s+element)?|element\s+info)\s+(?:for\s+|of\s+|about\s+)?([A-Za-z]+|\d{1,3})\s*\??$/i,
];

function lookupPeriodicElement(prompt) {
  const q = String(prompt || "").trim();
  for (const re of ELEMENT_QUERY_PATTERNS) {
    const m = q.match(re);
    if (!m) continue;
    const key = m[1].trim().toLowerCase();
    const el = /^\d+$/.test(key) ? ELEMENTS_BY_NUM.get(Number(key)) : ELEMENTS_BY_KEY.get(key);
    if (!el) continue;
    return [
      `**${el.name} (${el.symbol})** is chemical element **#${el.number}** in the periodic table.`,
      "",
      "| Property | Value |",
      "| --- | --- |",
      `| Element Name | ${el.name} |`,
      `| Symbol | ${el.symbol} |`,
      `| Atomic Number (Z) | ${el.number} |`,
      `| Standard Atomic Mass | ${el.mass} u |`,
      `| Group / Category | Group ${el.group} — ${el.category} |`,
    ].join("\n");
  }
  return null;
}

const STEM_FORMULAS = [
  {
    re: /^(?:what(?:'s|\s+is)\s+(?:the\s+)?)?ohm(?:'?s)?\s+law(?:\s+formula)?\s*\??$/i,
    title: "Ohm's Law",
    eq: "V = I × R",
    notes: [["V", "Voltage / Potential difference (Volts, V)"], ["I", "Electric current (Amperes, A)"], ["R", "Resistance (Ohms, Ω)"]],
  },
  {
    re: /^(?:what(?:'s|\s+is)\s+(?:the\s+)?)?quadratic\s+formula\s*\??$/i,
    title: "Quadratic Formula (ax² + bx + c = 0)",
    eq: "x = (-b ± √(b² - 4ac)) / (2a)",
    notes: [["a, b, c", "Real coefficients with a ≠ 0"], ["Δ = b² - 4ac", "Discriminant (Δ > 0 two real roots, Δ = 0 one repeated root)"]],
  },
  {
    re: /^(?:what(?:'s|\s+is)\s+(?:the\s+)?)?kinetic\s+energy(?:\s+formula)?\s*\??$/i,
    title: "Kinetic Energy",
    eq: "KE = ½ m v²",
    notes: [["KE", "Kinetic energy (Joules, J)"], ["m", "Mass (kg)"], ["v", "Speed / velocity magnitude (m/s)"]],
  },
  {
    re: /^(?:what(?:'s|\s+is)\s+(?:the\s+)?)?(?:gravitational\s+)?potential\s+energy(?:\s+formula)?\s*\??$/i,
    title: "Gravitational Potential Energy",
    eq: "PE = m g h",
    notes: [["m", "Mass (kg)"], ["g", "Acceleration due to gravity (≈ 9.81 m/s² on Earth)"], ["h", "Height above reference level (m)"]],
  },
  {
    re: /^(?:what(?:'s|\s+is)\s+(?:the\s+)?)?ideal\s+gas\s+law(?:\s+formula)?\s*\??$/i,
    title: "Ideal Gas Law",
    eq: "PV = nRT",
    notes: [["P", "Pressure (Pa or atm)"], ["V", "Volume (m³ or L)"], ["n", "Amount of substance (moles)"], ["R", "8.314 J/(mol·K) or 0.0821 L·atm/(mol·K)"], ["T", "Absolute temperature (Kelvin, K)"]],
  },
  {
    re: /^(?:what(?:'s|\s+is)\s+(?:the\s+)?)?(?:newton(?:'?s)?\s+(?:second|2nd)\s+law|force)(?:\s+formula)?\s*\??$/i,
    title: "Newton's Second Law of Motion",
    eq: "F = m × a",
    notes: [["F", "Net force (Newtons, N)"], ["m", "Mass (kg)"], ["a", "Acceleration (m/s²)"]],
  },
  {
    re: /^(?:what(?:'s|\s+is)\s+(?:the\s+)?)?(?:universal\s+)?gravitation(?:al\s+force)?\s+formula\s*\??$/i,
    title: "Newton's Law of Universal Gravitation",
    eq: "F = G (m₁ m₂) / r²",
    notes: [["G", "6.674 × 10⁻¹¹ N·m²/kg²"], ["m₁, m₂", "Masses of the two bodies (kg)"], ["r", "Distance between centers (m)"]],
  },
  {
    re: /^(?:what(?:'s|\s+is)\s+(?:the\s+)?)?(?:pythagorean|pythagoras)\s+theorem(?:\s+formula)?\s*\??$/i,
    title: "Pythagorean Theorem (Right Triangle)",
    eq: "a² + b² = c²",
    notes: [["a, b", "Legs adjacent to the 90° right angle"], ["c", "Hypotenuse (longest side opposite 90°)"]],
  },
  {
    re: /^(?:what(?:'s|\s+is)\s+(?:the\s+)?)?molarity\s+formula\s*\??$/i,
    title: "Molarity (Molar Concentration)",
    eq: "M = n / V",
    notes: [["M", "Molarity (mol/L or M)"], ["n", "Moles of solute (mass / molar mass)"], ["V", "Volume of solution in litres (L)"]],
  },
  {
    re: /^(?:what(?:'s|\s+is)\s+(?:the\s+)?)?ph\s+formula\s*\??$/i,
    title: "pH Formula",
    eq: "pH = -log₁₀[H⁺]",
    notes: [["[H⁺]", "Hydronium / hydrogen ion concentration (mol/L)"], ["Scale (25 °C)", "< 7 Acidic · 7 Neutral · > 7 Basic (pH + pOH = 14)"]],
  },
  {
    re: /^(?:what(?:'s|\s+is)\s+(?:the\s+)?)?(?:thin\s+)?(?:lens|lens\s+maker'?s?)\s+formula\s*\??$/i,
    title: "Thin Lens Formula",
    eq: "1/f = 1/v - 1/u",
    notes: [["f", "Focal length (+ convex, - concave)"], ["v", "Image distance"], ["u", "Object distance (Cartesian sign convention)"]],
  },
  {
    re: /^(?:what(?:'s|\s+is)\s+(?:the\s+)?)?mirror\s+formula\s*\??$/i,
    title: "Spherical Mirror Formula",
    eq: "1/f = 1/v + 1/u",
    notes: [["f", "Focal length (R/2)"], ["v", "Image distance"], ["u", "Object distance (Cartesian sign convention)"]],
  },
  {
    re: /^(?:what(?:'s|\s+is)\s+(?:the\s+)?)?(?:de\s+broglie(?:\s+wavelength)?|coulomb(?:'?s)?\s+law)(?:\s+formula)?\s*\??$/i,
    title: "Electrostatics / Quantum Reference",
    eq: "Coulomb: F = k q₁ q₂ / r²  |  de Broglie: λ = h / (mv)",
    notes: [["k", "8.988 × 10⁹ N·m²/C²"], ["h", "Planck's constant (6.626 × 10⁻³⁴ J·s)"]],
  },
  {
    re: /^(?:what(?:'s|\s+is)\s+(?:the\s+)?)?kinematic(?:s)?\s+equations?(?:\s+formulas?)?\s*\??$/i,
    title: "Three Equations of Uniformly Accelerated Motion",
    eq: "v = u + at  |  s = ut + ½at²  |  v² = u² + 2as",
    notes: [["u, v", "Initial and final velocity (m/s)"], ["a", "Uniform acceleration (m/s²)"], ["s, t", "Displacement (m) and time (s)"]],
  },
];

function lookupStemFormula(prompt) {
  const q = String(prompt || "").trim();
  for (const item of STEM_FORMULAS) {
    if (!item.re.test(q)) continue;
    const rows = item.notes.map(([sym, desc]) => `| ${sym} | ${desc} |`).join("\n");
    return [
      `**${item.title}:** \`${item.eq}\``,
      "",
      "| Symbol | Meaning / SI Unit |",
      "| --- | --- |",
      rows,
    ].join("\n");
  }
  return null;
}

const INDIA_CIVIC_PACK = Object.freeze({
  14: ["Equality before law", "Guarantees equality before the law and equal protection of the laws within India."],
  15: ["Prohibition of discrimination", "Prohibits discrimination by the State on grounds of religion, race, caste, sex, or place of birth."],
  16: ["Equality of opportunity in public employment", "Ensures equal opportunity for all citizens in matters relating to public employment."],
  17: ["Abolition of Untouchability", "Abolishes untouchability and makes its practice in any form a punishable offence."],
  19: ["Right to Freedom", "Protects six core freedoms including speech & expression, peaceful assembly, association, movement, residence, and profession (subject to reasonable restrictions)."],
  21: ["Protection of life and personal liberty", "No person shall be deprived of life or personal liberty except according to procedure established by law (covers dignity, privacy, and clean environment per Supreme Court rulings)."],
  "21a": ["Right to Education", "Makes free and compulsory education a Fundamental Right for all children aged 6 to 14 years."],
  32: ["Right to Constitutional Remedies", "Empowers citizens to move the Supreme Court directly via writs (Habeas Corpus, Mandamus, Prohibition, Quo Warranto, Certiorari) to enforce Fundamental Rights."],
  44: ["Uniform Civil Code (DPSP)", "Directs the State to endeavour to secure a Uniform Civil Code for citizens throughout India (Directive Principle of State Policy)."],
  "51a": ["Fundamental Duties", "Lists 11 Fundamental Duties of Indian citizens inserted by the 42nd Amendment (1976) and expanded by the 86th Amendment (2002)."],
  352: ["National Emergency", "Empowers the President to proclaim a National Emergency in case of war, external aggression, or armed rebellion."],
  356: ["President's Rule (State Emergency)", "Covers failure of constitutional machinery in a State (President's Rule)."],
  360: ["Financial Emergency", "Provides for proclamation of Financial Emergency if India's financial stability or credit is threatened."],
  368: ["Power of Parliament to amend the Constitution", "Sets out the special-majority and state-ratification procedures to amend the Constitution of India."],
});

function lookupIndiaReference(prompt) {
  const q = String(prompt || "").trim();
  const artMatch = q.match(/^(?:what(?:'s|\s+is)\s+)?article\s+(\d{1,3}[a-z]?)(?:\s+of\s+(?:the\s+)?(?:indian\s+)?constitution)?\s*\??$/i);
  if (artMatch) {
    const code = artMatch[1].toLowerCase();
    const entry = INDIA_CIVIC_PACK[code];
    if (entry) {
      return `**Article ${artMatch[1].toUpperCase()} of the Constitution of India — ${entry[0]}**\n\n- **Summary:** ${entry[1]}\n- **Official text:** [India Code / Constitution Portal](https://legislative.gov.in/constitution-of-india/)`;
    }
  }
  if (/^(?:what\s+are\s+(?:the\s+)?)?(?:indian\s+)?emergency\s+(?:helplines?|numbers?)\s*\??$/i.test(q)) {
    return [
      "## Official Government of India Emergency Helplines",
      "",
      "| Service | Number / Portal |",
      "| --- | --- |",
      "| All-in-One Emergency (ERSS) | **112** |",
      "| Police / Fire / Ambulance | **100** / **101** / **102 / 108** |",
      "| Cyber Crime Reporting | **1930** · [cybercrime.gov.in](https://cybercrime.gov.in/) |",
      "| Women & Child Helpline | **181 / 1091** · **1098** (Childline) |",
      "| Tele-MANAS Mental Health (MoHFW) | **14416 / 1800-891-4416** |",
      "| National Consumer Helpline | **1915** · [consumerhelpline.gov.in](https://consumerhelpline.gov.in/) |",
    ].join("\n");
  }
  return null;
}

/**
 * Combined zero-LLM study pack resolver invoked for fast deterministic answers.
 * Returns clean formatted Markdown or null.
 */
export function lookupStudyPack(prompt) {
  return lookupPeriodicElement(prompt) || lookupStemFormula(prompt) || lookupIndiaReference(prompt) || null;
}
