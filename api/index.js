// index.js — Express + Postgres API for GK Practice
"use strict";
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const { Pool } = require("pg");

// ----------------------- App & CORS -----------------------------
const app = express();
const isProd = process.env.NODE_ENV === "production";

const allowOrigin = process.env.CORS_ORIGIN || "*"; // set to your site in prod
app.use(
  cors({
    origin: allowOrigin,
    credentials: false,
  })
);

app.use(express.json({ limit: "1mb" }));

// ----------------------- Static frontend -----------------------
const PUBLIC_DIR = path.join(__dirname, "public");
app.use(
  express.static(PUBLIC_DIR, {
    maxAge: isProd ? "7d" : 0,
    etag: isProd,
    lastModified: isProd,
    cacheControl: true,
  })
);

// ----------------------- DB connection -------------------------
const poolCfgFromParts = {
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 5432),
  user: process.env.PGUSER || "examuser",
  password: process.env.PGPASSWORD || "exam_pass",
  database: process.env.PGDATABASE || "exams",
};

const poolCfg = process.env.DATABASE_URL
  ? { connectionString: process.env.DATABASE_URL }
  : poolCfgFromParts;

// Accept either PGSSLMODE=require or PGSSL=require (compat)
const sslFlag =
  String(process.env.PGSSLMODE || process.env.PGSSL || "")
    .toLowerCase()
    .trim() === "require";

// Use SSL on RDS (and most prod setups)
if (sslFlag || isProd) {
  poolCfg.ssl = { rejectUnauthorized: false };
}

// Sensible pool timeouts
const pool = new Pool({
  ...poolCfg,
  max: Number(process.env.PGPOOL_MAX || 10),
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

pool.on("error", (err) => {
  console.error("[pg] unexpected error on idle client:", err);
});

// tiny helper
async function q(sql, params = []) {
  const t0 = Date.now();
  try {
    const res = await pool.query(sql, params);
    return res;
  } catch (e) {
    console.error("[pg] query failed:", { sql, params, message: e.message });
    throw e;
  } finally {
    const ms = Date.now() - t0;
    if (ms > 500) console.warn(`[pg] slow query ${ms}ms`);
  }
}

// ----------------------- Categories registry -------------------
const CATEGORIES = [
  { slug: "ramsar",               title: "Ramsar Sites",                                   cover: "/covers/ramsar.png" },
  { slug: "airports",             title: "Airports (India & World)",                       cover: "/covers/AiportIndia.png" },
  { slug: "biosphere-reserves",   title: "Biosphere Reserves of India",                    cover: "/covers/BioSphere.png" },
  { slug: "bird-sanctuaries",     title: "Bird Sanctuaries of India",                      cover: "/covers/BirdSanctries.png" },
  { slug: "classical-dances",     title: "Classical Dances of India",                      cover: "/covers/ClassicalDances.png" },
  { slug: "elephant-reserves",    title: "Elephant Reserves of India",                     cover: "/covers/ElephantReserve.png" },
  { slug: "first-persons",        title: "First Persons of India",                         cover: "/covers/FirstPerson.png" },
  { slug: "awards",               title: "Important Awards in India",                      cover: "/covers/ImportantAwards.png" },
  { slug: "important-days",       title: "Important Days",                                 cover: "/covers/ImportantDays.png" },
  { slug: "defence-exercises",    title: "Important Defence Exercises",                    cover: "/covers/ImportantDefence.png" },
  { slug: "psu-ratnas",           title: "Maharatna / Navratna / Miniratna PSUs",          cover: "/covers/Maharatnas.png" },
  { slug: "ports",                title: "Major & Minor Ports of India",                   cover: "/covers/MajorPorts.png" },
  { slug: "military-operations",  title: "Military Operations of India",                   cover: "/covers/MilitaryOperations.png" },
  { slug: "mountains",            title: "Mountains in India",                             cover: "/covers/MountainsIndia.png" },
  { slug: "state-emblem",         title: "State Emblem of India",                          cover: "/covers/NationalEmblem.png" },
  { slug: "national-parks",       title: "National Parks of India",                        cover: "/covers/NationalParks.png" },
  { slug: "nobel",                title: "Nobel Prize & India",                            cover: "/covers/NoblePrize.png" },
  { slug: "nuclear",              title: "Nuclear Power Plants",                           cover: "/covers/Nuclear.png" },
  { slug: "oil-refineries",       title: "Oil Refineries of India",                        cover: "/covers/OilRefi.png" },
  { slug: "olympics-india",       title: "Olympics & India",                               cover: "/covers/OlympicsandIndia.png" },
  { slug: "books-india",          title: "Popular Books (India)",                          cover: "/covers/PopularBooks.png" },
  { slug: "tiger-reserves",       title: "Tiger Reserves of India",                        cover: "/covers/TigerReserve.png" },
  { slug: "unesco",               title: "UNESCO Heritage Sites of India",                 cover: "/covers/unesco.png" },
  { slug: "wildlife-sanctuaries", title: "Wildlife Sanctuaries of India",                  cover: "/covers/WildLifeSanctries.png" },
];

const OP_META = {
  "operation-polo": { title: "Operation Polo" },
  "operation-hat":  { title: "Operation Hat"  },
};

const DEFAULT_OP_COVER = "/covers/default-op.png";
const opTitle = (slug) =>
  OP_META[slug]?.title ??
  (slug || "").replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

function resolveOpCover(slug) {
  const clean = (slug || "").trim();
  if (!clean) return DEFAULT_OP_COVER;

  const stems = new Set();
  const bases = [clean, clean.toLowerCase()];

  for (const b of bases) {
    stems.add(b);
    stems.add(b.replace(/\s+/g, "_"));
    stems.add(b.replace(/\s+/g, "-"));
    stems.add(b.replace(/[-\s]+/g, "_"));
    stems.add(b.replace(/[-\s]+/g, "-"));
    stems.add(b.replace(/_/g, "-"));
    stems.add(b.replace(/-/g, "_"));
  }

  const exts = ["png", "jpg", "jpeg", "webp", "PNG", "JPG", "JPEG", "WEBP"];

  for (const stem of stems) {
    for (const ext of exts) {
      const rel = `covers/ops/${stem}.${ext}`;
      const abs = path.join(PUBLIC_DIR, rel);
      if (fs.existsSync(abs)) {
        const v = (fs.statSync(abs).mtimeMs | 0).toString();
        return `/${rel}?v=${v}`;
      }
    }
  }
  return DEFAULT_OP_COVER;
}

// ----------------------- Routes --------------------------------

// Liveness (no DB)
app.get("/api/healthz", (_req, res) => res.json({ ok: true, uptime: process.uptime() }));

// Readiness (checks DB)
app.get("/api/readyz", async (_req, res) => {
  try {
    await q("select 1");
    res.json({ ok: true });
  } catch {
    res.status(500).json({ ok: false });
  }
});

// Categories with counts (published only)
app.get("/api/categories", async (_req, res, next) => {
  try {
    const { rows } = await q(
      `select trim(category) as category, count(*)::int as count
         from item
        where status = 'published' and category is not null
        group by trim(category)`
    );
    const counts = new Map(rows.map((r) => [r.category, r.count]));
    const payload = CATEGORIES.map((c) => ({ ...c, count: counts.get(c.slug) || 0 }));
    res.json({ categories: payload });
  } catch (e) {
    next(e);
  }
});

// Operations (ops) inside a category
app.get("/api/ops", async (req, res, next) => {
  try {
    const category = String(req.query.category || "").trim();
    if (!category) return res.status(400).json({ error: "missing_category" });

    const { rows } = await q(
      `select trim(op) as op, count(*)::int as count
         from item
        where status = 'published' and trim(category) = $1 and op is not null
        group by trim(op)
        order by trim(op)`,
      [category]
    );

    const ops = rows.map((r) => {
      const slug = (r.op || "").trim();
      return { slug, title: opTitle(slug), cover: resolveOpCover(slug), count: r.count };
    });

    res.json({ ops });
  } catch (e) {
    next(e);
  }
});

// Items list (IDs + stems) for a category (and optional op)
app.get("/api/items", async (req, res, next) => {
  try {
    const category = String(req.query.category || "").trim();
    const op = req.query.op ? String(req.query.op).trim() : null;
    if (!category) return res.status(400).json({ error: "missing_category" });

    const params = [category];
    const where = [`status='published'`, `trim(category) = $1`];
    if (op) { params.push(op); where.push(`trim(op) = $${params.length}`); }

    const limit = Math.min(parseInt(req.query.limit || "1000", 10), 2000);
    const offset = Math.max(parseInt(req.query.offset || "0", 10), 0);

    const { rows } = await q(
      `select id, stem
         from item
        where ${where.join(" and ")}
        order by id
        limit ${limit} offset ${offset}`,
      params
    );

    res.json({ items: rows, limit, offset });
  } catch (e) {
    next(e);
  }
});

// Random item (optionally by category/op)
app.get("/api/items/random", async (req, res, next) => {
  try {
    const params = [];
    const where = [`status='published'`];

    if (req.query.category) {
      params.push(String(req.query.category).trim());
      where.push(`trim(category) = $${params.length}`);
    }
    if (req.query.op) {
      params.push(String(req.query.op).trim());
      where.push(`trim(op) = $${params.length}`);
    }

    const { rows } = await q(
      `select id from item where ${where.join(" and ")} order by random() limit 1`,
      params
    );
    if (!rows.length) return res.status(404).json({ error: "not_found" });
    res.json(rows[0]);
  } catch (e) {
    next(e);
  }
});

// One full item (includes media refs)
app.get("/api/items/:id", async (req, res, next) => {
  try {
    const { rows } = await q(
      `select id, category, op, type, stem, options, "key", hints, solution, difficulty,
              coalesce((
                select json_agg(json_build_object('id', m.id, 'role', m.role, 'mime', m.mime))
                from media m where m.item_id = item.id
              ), '[]') as media
         from item
        where id = $1`,
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: "not_found" });
    res.json(rows[0]);
  } catch (e) {
    next(e);
  }
});

// Media bytes
app.get("/api/media/:id", async (req, res, next) => {
  try {
    const { rows } = await q("select mime, bytes from media where id = $1", [req.params.id]);
    if (!rows.length) return res.status(404).end();
    res.set("Content-Type", rows[0].mime);
    res.set("Cache-Control", "public, max-age=31536000, immutable");
    res.send(rows[0].bytes);
  } catch (e) {
    next(e);
  }
});

// 404 for unknown /api paths
app.use("/api", (_req, res) => res.status(404).json({ error: "not_found" }));

// Error handler
app.use((err, _req, res, _next) => {
  console.error("[api] error:", err);
  res.status(500).json({ error: "server_error" });
});

// ----------------------- Start & Shutdown -----------------------
const PORT = Number(process.env.PORT || 4000);
const server = app.listen(PORT, () => {
  console.log(
    `API running on http://localhost:${PORT} (NODE_ENV=${process.env.NODE_ENV || "development"})`
  );
});

function shutdown(signal) {
  console.log(`\n${signal} received. Shutting down...`);
  server.close(() => {
    pool.end().then(() => {
      console.log("Closed HTTP server and DB pool.");
      process.exit(0);
    });
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
