// Vansakhi backup: copies the database and every photo, video and sound to a folder on this computer.
//
//   node scripts/backup.mjs            database and media
//   node scripts/backup.mjs --db       database only (quick: run it every night)
//   node scripts/backup.mjs --media    media only (new files are downloaded; run it every week)
//
// Where: the "Vansakhi Backups" folder next to the Vansakhi folder (or VANSAKHI_BACKUP_DIR). Google Drive for
// desktop can then keep that folder in Drive. It reads the keys in .env.local; nothing goes anywhere else.
//
//   Vansakhi Backups/
//     database/2026-12-13/   every table as .json (complete, can be loaded back), and the main ones as .csv
//     media/Sightings/2026-12/2026-12-10  Swift butterfly  (Samiksha)  1.jpg
//     media/Adda/…   media/Curiosity/…   media/Other/…
//     backup.log

import { createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const KEEP_DATABASE_COPIES = 30; // dated database folders kept; older ones are removed

// ---------- settings ----------
function readEnv() {
  const env = { ...process.env };
  const file = join(ROOT, ".env.local");
  if (existsSync(file)) {
    for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !env[m[1]]) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
  return env;
}
const env = readEnv();
const OUT = resolve(env.VANSAKHI_BACKUP_DIR || join(ROOT, "..", "Vansakhi Backups"));
const args = new Set(process.argv.slice(2));
const doDb = args.has("--db") || !args.has("--media");
const doMedia = args.has("--media") || !args.has("--db");

const need = (...names) => {
  const missing = names.filter((n) => !env[n]);
  if (missing.length) throw new Error(`Missing in .env.local: ${missing.join(", ")}`);
};

const log = (msg) => {
  const line = `${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}  ${msg}`;
  console.log(line);
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "backup.log"), line + "\n", { flag: "a" });
};

// ---------- helpers ----------
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }); // 2026-12-13
const dayOf = (iso) => (iso ? new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) : "undated");

/** Safe as a Windows file name: no \ / : * ? " < > |, no trailing dots or spaces, not too long. */
export function safeName(s) {
  return (
    String(s ?? "")
      .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/[. ]+$/, "")
      .slice(0, 90) || "Unnamed"
  );
}

function csv(rows, columns) {
  const cell = (v) => {
    if (v === null || v === undefined) return "";
    const s = typeof v === "object" ? JSON.stringify(v) : String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // A byte-order mark so Excel reads Hindi and other non-English text correctly.
  return "﻿" + [columns.join(","), ...rows.map((r) => columns.map((c) => cell(r[c])).join(","))].join("\r\n") + "\r\n";
}

// ---------- database ----------
const TABLES = [
  "profiles", "species", "observations", "media", "observation_media", "identifications", "comments", "notes",
  "journal_entries", "links", "creations", "creation_media", "creation_links", "creation_reactions", "questions",
  "question_links", "explorations", "exploration_links", "exploration_media", "question_summary_history",
  "reports", "custom_fields",
];

async function allRows(db, table, select = "*") {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from(table).select(select).range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

const titleOf = (o) => o.species?.common_name || o.species?.scientific_name || o.species_guess || (o.kind ? `Unnamed ${o.kind}` : "Unnamed");

async function backupDatabase(db) {
  const dir = join(OUT, "database", today());
  mkdirSync(dir, { recursive: true });
  const counts = [];
  for (const table of TABLES) {
    try {
      const rows = await allRows(db, table);
      writeFileSync(join(dir, `${table}.json`), JSON.stringify(rows, null, 1));
      counts.push(`${table} ${rows.length}`);
    } catch (e) {
      counts.push(`${table} FAILED (${e.message})`);
    }
  }

  // Easy-to-read copies of the main things, for opening in Excel.
  const names = new Map((await allRows(db, "profiles", "id, name")).map((p) => [p.id, p.name]));
  const sightings = await allRows(
    db,
    "observations",
    "id, observed_at, place_name, lat, lng, species_guess, kind, count, notes, id_status, observer_id, species:species_id (common_name, scientific_name, family)",
  );
  writeFileSync(
    join(dir, "sightings.csv"),
    csv(
      sightings.map((o) => ({
        date: dayOf(o.observed_at),
        name: titleOf(o),
        scientific_name: o.species?.scientific_name,
        family: o.species?.family,
        kind: o.kind,
        by: names.get(o.observer_id),
        place: o.place_name,
        lat: o.lat,
        lng: o.lng,
        count: o.count,
        status: o.id_status,
        notes: o.notes,
        link: `https://vansakhi.vercel.app/observations/${o.id}`,
      })),
      ["date", "name", "scientific_name", "family", "kind", "by", "place", "lat", "lng", "count", "status", "notes", "link"],
    ),
  );
  const entries = await allRows(db, "journal_entries");
  writeFileSync(
    join(dir, "journal.csv"),
    csv(entries.map((j) => ({ ...j, by: names.get(j.owner_id) })), Object.keys(entries[0] ?? { title: "" }).concat("by")),
  );
  const creations = await allRows(db, "creations");
  writeFileSync(join(dir, "adda.csv"), csv(creations.map((c) => ({ ...c, by: names.get(c.author_id) })), ["created_at", "kind", "title", "by", "text_body", "link_url"]));
  const questions = await allRows(db, "questions");
  writeFileSync(join(dir, "curiosity-questions.csv"), csv(questions.map((q) => ({ ...q, by: names.get(q.asker_id) })), Object.keys(questions[0] ?? { question: "" }).concat("by")));
  const answers = await allRows(db, "explorations");
  writeFileSync(join(dir, "curiosity-answers.csv"), csv(answers.map((a) => ({ ...a, by: names.get(a.author_id) })), ["created_at", "question_id", "by", "confidence", "body", "sources"]));

  // Keep the newest copies only.
  const dated = readdirSync(join(OUT, "database")).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  for (const old of dated.slice(0, Math.max(0, dated.length - KEEP_DATABASE_COPIES))) rmSync(join(OUT, "database", old), { recursive: true, force: true });

  log(`Database copied to database/${today()}: ${counts.join(", ")}`);
}

// ---------- media ----------
async function backupMedia(db) {
  need("R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET");
  const s3 = new S3Client({
    region: "auto",
    endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY },
  });

  const names = new Map((await allRows(db, "profiles", "id, name")).map((p) => [p.id, p.name]));
  const media = await allRows(db, "media", "id, owner_id, file_key, media_type, mime_type, created_at");
  const obs = new Map((await allRows(db, "observations", "id, observed_at, observer_id, species_guess, kind, species:species_id (common_name, scientific_name)")).map((o) => [o.id, o]));
  const creations = new Map((await allRows(db, "creations", "id, title, author_id, created_at")).map((c) => [c.id, c]));
  const answers = new Map((await allRows(db, "explorations", "id, question_id, author_id, created_at")).map((a) => [a.id, a]));
  const questions = new Map((await allRows(db, "questions", "id, question")).map((q) => [q.id, q]));

  // Where each file belongs, and what to call it.
  const home = new Map(); // media id -> { folder, base }
  for (const om of await allRows(db, "observation_media", "observation_id, media_id, position")) {
    const o = obs.get(om.observation_id);
    if (!o) continue;
    const d = dayOf(o.observed_at);
    home.set(om.media_id, { folder: join("Sightings", d.slice(0, 7)), base: `${d}  ${safeName(titleOf(o))}  (${safeName(names.get(o.observer_id) ?? "someone")})`, order: om.position ?? 0 });
  }
  for (const cm of await allRows(db, "creation_media", "creation_id, media_id, position")) {
    const c = creations.get(cm.creation_id);
    if (!c) continue;
    home.set(cm.media_id, { folder: "Adda", base: `${dayOf(c.created_at)}  ${safeName(c.title)}  (${safeName(names.get(c.author_id) ?? "someone")})`, order: cm.position ?? 0 });
  }
  for (const em of await allRows(db, "exploration_media", "exploration_id, media_id, position, caption")) {
    const a = answers.get(em.exploration_id);
    if (!a) continue;
    const q = questions.get(a.question_id);
    home.set(em.media_id, {
      folder: join("Curiosity", safeName(q?.question ?? "Question")),
      base: `${dayOf(a.created_at)}  ${safeName(em.caption)}  (${safeName(names.get(a.author_id) ?? "someone")})`,
      order: em.position ?? 0,
    });
  }

  // Number files that share a name: "… 1.jpg", "… 2.mp4".
  const groups = new Map();
  for (const m of media) {
    const h = home.get(m.id) ?? { folder: "Other", base: `${dayOf(m.created_at)}  (${safeName(names.get(m.owner_id) ?? "someone")})`, order: 0 };
    const key = join(h.folder, h.base);
    groups.set(key, [...(groups.get(key) ?? []), { m, h }]);
  }

  const manifestFile = join(OUT, "media", "manifest.json");
  const manifest = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, "utf8")) : {}; // media id -> relative path
  let downloaded = 0, renamed = 0, kept = 0, failed = 0;
  for (const [key, items] of groups) {
    items.sort((a, b) => a.h.order - b.h.order || String(a.m.created_at).localeCompare(String(b.m.created_at)));
    for (const [i, { m }] of items.entries()) {
      const ext = (extname(m.file_key) || "").toLowerCase() || ".bin";
      const rel = `${key}${items.length > 1 ? `  ${i + 1}` : ""}${ext}`;
      const path = join(OUT, "media", rel);
      const before = manifest[m.id] && join(OUT, "media", manifest[m.id]);
      try {
        if (existsSync(path)) {
          kept++;
        } else if (before && existsSync(before)) {
          // Same file, new name (e.g. the species was corrected): rename, don't download again.
          mkdirSync(dirname(path), { recursive: true });
          renameSync(before, path);
          renamed++;
        } else {
          mkdirSync(dirname(path), { recursive: true });
          const obj = await s3.send(new GetObjectCommand({ Bucket: env.R2_BUCKET, Key: m.file_key }));
          await pipeline(obj.Body, createWriteStream(path + ".part"));
          renameSync(path + ".part", path);
          downloaded++;
        }
        manifest[m.id] = rel;
      } catch (e) {
        failed++;
        log(`Could not copy ${m.file_key}: ${e.message}`);
      }
    }
  }
  mkdirSync(dirname(manifestFile), { recursive: true });
  writeFileSync(manifestFile, JSON.stringify(manifest, null, 1));
  log(`Media: ${downloaded} new, ${renamed} renamed, ${kept} already there${failed ? `, ${failed} failed (see above)` : ""}.`);
}

// ---------- run ----------
async function main() {
  need("NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SECRET_KEY");
  const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
  log(`Backup started (${[doDb && "database", doMedia && "media"].filter(Boolean).join(" and ")}) into ${OUT}`);
  if (doDb) await backupDatabase(db);
  if (doMedia) await backupMedia(db);
  log("Backup finished.");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    try {
      log(`BACKUP FAILED: ${e.message}`);
    } catch {
      console.error(e);
    }
    process.exit(1);
  });
}
