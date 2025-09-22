const { Pool } = require("pg");
require("dotenv").config({ path: ".env" });

const pool = new Pool({
  connectionString: process.env.DATABASE_URL ||
    "postgres://examuser:exam_pass@127.0.0.1:5432/exams"
});

// helper
const mcq = (id, stem, options, keyIndex, hints, solution, difficulty = 2) => ({
  id,
  category: "military-operations",
  type: "mcq_single",
  stem,
  options,
  key: [keyIndex],
  hints: hints || [],
  solution,
  difficulty,
  status: "published"
});

// ---- Operation Polo set ----
const ITEMS = [
  mcq(
    "milops_polo_001",
    "“Operation Polo” was the code name for which 1948 event?",
    [
      "Indian Police Action to integrate Hyderabad State",
      "Liberation of Goa from Portuguese rule",
      "Annexation of Junagadh",
      "Merger of Sikkim with India"
    ],
    0,
    ["Think of a September 1948 police action in the Deccan."],
    "Operation Polo was the Indian ‘police action’ to integrate Hyderabad State in September 1948."
  ),

  mcq(
    "milops_polo_002",
    "Operation Polo took place in which month and year?",
    ["August 1947", "September 1948", "January 1950", "December 1949"],
    1,
    ["It happened more than a year after Independence."],
    "The military action occurred in mid-September 1948."
  ),

  mcq(
    "milops_polo_003",
    "Who was the last Nizam of Hyderabad at the time of Operation Polo?",
    [
      "Mir Osman Ali Khan (Asaf Jah VII)",
      "Nawab of Bhopal",
      "Sayajirao Gaekwad III",
      "Hari Singh"
    ],
    0,
    ["‘Asaf Jah VII’ is the key title."],
    "Mir Osman Ali Khan, Asaf Jah VII, was the last Nizam of Hyderabad."
  ),

  mcq(
    "milops_polo_004",
    "Which Indian leader, as Home Minister, spearheaded the integration of princely states including Hyderabad?",
    ["Sardar Vallabhbhai Patel", "C. Rajagopalachari", "Jawaharlal Nehru", "Dr. B. R. Ambedkar"],
    0,
    ["Known as the ‘Iron Man of India’."],
    "Sardar Vallabhbhai Patel, the Home Minister, led the integration policy."
  ),

  mcq(
    "milops_polo_005",
    "Before Operation Polo, India and Hyderabad had an arrangement to maintain the status quo. What was it called?",
    ["Poona Pact", "Standstill Agreement", "Tashkent Agreement", "Simla Agreement"],
    1,
    ["It was meant to keep things unchanged for a period."],
    "The Standstill Agreement allowed status quo while talks continued."
  ),

  mcq(
    "milops_polo_006",
    "Which militia supported the Nizam’s regime and opposed Hyderabad’s integration with India?",
    ["Mukti Bahini", "Razakars", "Azad Hind Fauj", "INA Peace Guard"],
    1,
    ["Led locally, they were accused of excesses."],
    "The Razakars were a paramilitary volunteer force backing the Nizam’s position."
  ),

  mcq(
    "milops_polo_007",
    "Who commanded the main Indian Army formation that entered Hyderabad during Operation Polo?",
    ["Maj. Gen. J. N. Chaudhuri", "Field Marshal K. M. Cariappa", "Gen. Sam Manekshaw", "Lt. Gen. Rajendra Sinhji"],
    0,
    ["He later became Chief of Army Staff."],
    "Maj. Gen. J. N. Chaudhuri commanded the operation."
  ),

  mcq(
    "milops_polo_008",
    "On which date did the Nizam announce surrender/ceasefire leading to Hyderabad’s accession?",
    ["September 17, 1948", "August 15, 1947", "January 26, 1950", "October 2, 1948"],
    0,
    ["Mid-September, two days after the main action began."],
    "The Nizam accepted the terms on September 17, 1948."
  ),

  mcq(
    "milops_polo_009",
    "Sardar Patel referred to the idea of an independent Hyderabad as:",
    [
      "“A laboratory of democracy”",
      "“An ulcer in the heart of India”",
      "“A citadel of federalism”",
      "“A model princely state”"
    ],
    1,
    ["A strongly worded medical metaphor."],
    "Patel called an independent Hyderabad “an ulcer in the heart of India.”"
  ),

  mcq(
    "milops_polo_010",
    "After Hyderabad’s integration, the Nizam was retained as the constitutional head of the state with what title?",
    ["Diwan", "Rajpramukh", "Governor-General", "Prime Minister"],
    1,
    ["A title used for some princely heads in the constitutional setup."],
    "The Nizam later served as Rajpramukh (constitutional head) of Hyderabad State."
  ),

  mcq(
    "milops_polo_011",
    "Which of the following is NOT correctly matched with Operation Polo?",
    [
      "Year: 1948 — Correct",
      "Target: Hyderabad State — Correct",
      "Indian objective: prevent accession — Incorrect",
      "Code name: Police Action — Correct"
    ],
    2,
    ["The goal was integration with India, not preventing accession."],
    "Statement 3 is incorrect; Operation Polo aimed to integrate Hyderabad with India."
  ),

  mcq(
    "milops_polo_012",
    "In August 1947, the Nizam’s stance was to:",
    [
      "Accede immediately to India",
      "Remain independent of both India and Pakistan",
      "Accede to Pakistan",
      "Hold a plebiscite under UN supervision"
    ],
    1,
    ["He sought independence rather than immediate accession."],
    "The Nizam attempted to maintain Hyderabad as an independent entity after August 1947."
  )
];

// upsert (kept schema-safe: no assumptions about extra columns)
const UPSERT = `
  INSERT INTO item (id, category, type, stem, options, key, hints, solution, difficulty, status)
  VALUES ($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7::jsonb,$8,$9,$10)
  ON CONFLICT (id) DO UPDATE SET
    category = EXCLUDED.category,
    stem     = EXCLUDED.stem,
    options  = EXCLUDED.options,
    key      = EXCLUDED.key,
    hints    = EXCLUDED.hints,
    solution = EXCLUDED.solution,
    difficulty = EXCLUDED.difficulty,
    status   = EXCLUDED.status
  RETURNING id;
`;

(async () => {
  try {
    for (const it of ITEMS) {
      const params = [
        it.id, it.category, it.type, it.stem,
        JSON.stringify(it.options),
        JSON.stringify(it.key),
        JSON.stringify(it.hints || []),
        it.solution || null,
        it.difficulty || 2,
        it.status || "published"
      ];
      const { rows } = await pool.query(UPSERT, params);
      console.log("Upserted:", rows[0].id);
    }
  } catch (e) {
    console.error("Seed error:", e);
  } finally {
    await pool.end();
  }
})();
