import { test } from "node:test";
import { guessLanguage, languageLabel } from "../src/lib/languages.ts";
import { suggestTopics } from "../src/lib/curiosity-topics.ts";
import assert from "node:assert/strict";
import { instants, monthRange, rangeParams, readRange, seasonRange } from "../src/lib/date-range.ts";
import { categoryOf, kindsInSearch } from "../src/lib/categories.ts";
import { statusAfterNaming } from "../src/lib/id-status.ts";
import { hasHevcMarker } from "../src/lib/video-check.ts";
import { byNearness, cleanDoc, docText, istDateOf, istDayRange, mediaIdsIn, parseTags, searchTerm, withMediaUrls } from "../src/lib/journal-doc.ts";

const ID1 = "11111111-1111-4111-8111-111111111111";
const ID2 = "22222222-2222-4222-8222-222222222222";

test("cleanDoc keeps the editor's content and drops anything else", () => {
  const doc = cleanDoc({
    type: "doc",
    content: [
      { type: "heading", attrs: { level: 7 }, content: [{ type: "text", text: "Morning drive" }] },
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Saw a ", marks: [{ type: "bold" }, { type: "evil" }] },
          { type: "text", text: "tiger", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] },
          { type: "text", text: " near ", marks: [{ type: "link", attrs: { href: "https://maps.google.com", onclick: "x" } }] },
        ],
      },
      { type: "script", content: [{ type: "text", text: "bad" }] },
      { type: "media", attrs: { mediaId: ID1, kind: "video", src: "https://signed.example/expiring", extra: 1 } },
      { type: "media", attrs: { mediaId: "not-a-uuid" } },
    ],
  });
  assert.deepEqual(doc, {
    type: "doc",
    content: [
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Morning drive" }] },
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Saw a ", marks: [{ type: "bold" }] },
          { type: "text", text: "tiger" },
          { type: "text", text: " near ", marks: [{ type: "link", attrs: { href: "https://maps.google.com" } }] },
        ],
      },
      { type: "media", attrs: { mediaId: ID1, kind: "video" } },
    ],
  });
  assert.equal(cleanDoc({ type: "paragraph" }), null);
  assert.equal(cleanDoc("hello"), null);
});

test("media ids, view links and plain text", () => {
  const doc = {
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "Waterhole" }, { type: "hardBreak" }, { type: "text", text: "at dusk" }] },
      { type: "media", attrs: { mediaId: ID1, kind: "photo" } },
      { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Sambar" }] }] }] },
      { type: "media", attrs: { mediaId: ID2, kind: "photo" } },
      { type: "media", attrs: { mediaId: ID1, kind: "photo" } },
    ],
  };
  assert.deepEqual(mediaIdsIn(doc), [ID1, ID2]);
  assert.equal(docText(doc), "Waterhole at dusk\nSambar");

  // Media the reader can't see is left out; the rest gets its link.
  const shown = withMediaUrls(doc, new Map([[ID1, "https://view/1"]]));
  assert.deepEqual(mediaIdsIn(shown), [ID1]);
  assert.equal(shown.content!.filter((n) => n.type === "media").length, 2);
  assert.equal(shown.content![1].attrs!.src, "https://view/1");
});

test("tags, search words and India-time days", () => {
  assert.deepEqual(parseTags(" Birds, #tiger ,, birds, Nest "), ["birds", "tiger", "nest"]);
  assert.equal(searchTerm("  tiger, (cub)*  "), "tiger cub");
  assert.deepEqual(istDayRange("2026-11-20"), { from: "2026-11-19T18:30:00.000Z", to: "2026-11-20T18:30:00.000Z" });
  assert.equal(istDayRange("20-11-2026"), null);
});

test("istDateOf gives the India date of a moment", () => {
  assert.equal(istDateOf("2026-11-20T20:00:00Z"), "2026-11-21"); // 1:30 am next day in India
  assert.equal(istDateOf("2026-11-20T10:00:00Z"), "2026-11-20");
  assert.equal(istDateOf("not a date"), null);
});

test("liveTitle shows a renamed sighting's latest name, but never a title the writer chose", async () => {
  const { liveTitle } = await import("../src/lib/journal-doc.ts");
  const ant = { current: "Orange Weaver Ant", past: ["Weaver Ant", "weaver ant"] };
  assert.equal(liveTitle("Weaver ant", [ant]), "Orange Weaver Ant");
  assert.equal(liveTitle("weaver ant?", [ant]), "Orange Weaver Ant");
  assert.equal(liveTitle("Unknown species", [ant]), "Orange Weaver Ant");
  assert.equal(liveTitle("red ants?", [ant]), "Orange Weaver Ant"); // an old guess, one sighting
  assert.equal(liveTitle("Orange Weaver Ant", [ant]), "Orange Weaver Ant");
  assert.equal(liveTitle("Story: The Weaver Ants", [ant]), "Story: The Weaver Ants");
  assert.equal(liveTitle("Morning drive", [ant]), "Morning drive");
  assert.equal(liveTitle("Weaver ant", []), "Weaver ant");
  assert.equal(liveTitle("", [ant]), "");
});

test("byNearness puts the entry's day first, then the closest days either side", () => {
  const day = istDayRange("2026-11-20")!;
  const at = (iso: string) => ({ observed_at: iso });
  const items = [
    at("2026-11-10T06:00:00+05:30"), // 10 days before
    at("2026-11-20T17:00:00+05:30"), // same day, evening
    at("2026-11-22T08:00:00+05:30"), // 2 days after
    at("2026-11-19T18:00:00+05:30"), // the evening before
    at("2026-11-20T06:30:00+05:30"), // same day, morning
    at("2026-11-21T00:10:00+05:30"), // just after midnight
  ];
  assert.deepEqual(
    byNearness(items, day).map((x) => x.observed_at),
    [
      "2026-11-20T06:30:00+05:30",
      "2026-11-20T17:00:00+05:30",
      "2026-11-21T00:10:00+05:30",
      "2026-11-19T18:00:00+05:30",
      "2026-11-22T08:00:00+05:30",
      "2026-11-10T06:00:00+05:30",
    ],
  );
});

test("hasHevcMarker spots HEVC video tracks and ignores H.264 ones", () => {
  const box = (type: string) => new Uint8Array([0, 0, 0, 0x6c, ...Array.from(type, (c) => c.charCodeAt(0)), 0, 0, 0, 0]);
  assert.equal(hasHevcMarker(box("hvc1")), true);
  assert.equal(hasHevcMarker(box("hev1")), true);
  assert.equal(hasHevcMarker(box("avc1")), false);
  assert.equal(hasHevcMarker(new Uint8Array([0x68, 0x76, 0x63])), false); // cut short: "hvc"
});

test("statusAfterNaming follows the four-state rules", () => {
  const base = { named: true, sure: true, reviewer: false, current: null, speciesChanged: true } as const;
  assert.equal(statusAfterNaming({ ...base, named: false }), "needs_id");
  assert.equal(statusAfterNaming({ ...base, sure: false }), "suggested");
  assert.equal(statusAfterNaming(base), "self_confirmed");
  assert.equal(statusAfterNaming({ ...base, reviewer: true }), "verified");
  // A verified sighting keeps its badge when only notes change...
  assert.equal(statusAfterNaming({ ...base, current: "verified", speciesChanged: false }), "verified");
  // ...but not when an observer changes the name, or says they're no longer sure.
  assert.equal(statusAfterNaming({ ...base, current: "verified", speciesChanged: true }), "self_confirmed");
  assert.equal(statusAfterNaming({ ...base, current: "verified", speciesChanged: false, sure: false }), "suggested");
});

test("categoryOf sorts species into the type tabs", () => {
  assert.equal(categoryOf(null), "unnamed");
  assert.equal(categoryOf({ group_name: "Aves" }), "birds");
  assert.equal(categoryOf({ group_name: "Squamata" }), "reptiles");
  assert.equal(categoryOf({ group_name: "Arachnida" }), "arachnids");
  assert.equal(categoryOf({ group_name: "Agaricomycetes" }), "fungi");
  assert.equal(categoryOf({ group_name: "Magnoliopsida" }), "plants");
  assert.equal(categoryOf({ group_name: "Gastropoda" }), "others"); // snails
  assert.equal(categoryOf({ group_name: "Lepidoptera" }), "butterflies");
  assert.equal(categoryOf({ group_name: "Insecta" }), "insects");
  assert.equal(categoryOf({ group_name: null }), "others");
});

test("date ranges: months, Kanha seasons and from/to", () => {
  assert.deepEqual(monthRange("2026-10"), { from: "2026-10-01", to: "2026-10-31", label: "October 2026" });
  assert.equal(monthRange("2028-02")?.to, "2028-02-29"); // leap year
  // On 29 Nov 2026: this winter has begun; the latest monsoon and summer were this year.
  assert.deepEqual([seasonRange("winter", "2026-11-29").from, seasonRange("winter", "2026-11-29").to], ["2026-11-01", "2027-02-28"]);
  assert.equal(seasonRange("monsoon", "2026-11-29").from, "2026-07-01");
  // In May 2027, the latest winter was Nov 2026–Feb 2027, and the latest monsoon was in 2026.
  assert.equal(seasonRange("winter", "2027-05-10").from, "2026-11-01");
  assert.equal(seasonRange("monsoon", "2027-05-10").from, "2026-07-01");
  assert.equal(seasonRange("summer", "2027-05-10").from, "2027-03-01");
  assert.deepEqual(readRange({ from: "2026-10-31", to: "2026-10-01" }, "2026-11-29")?.from, "2026-10-01"); // swapped
  assert.equal(readRange({}, "2026-11-29"), null);
  // A day range covers the whole India day.
  assert.deepEqual(instants({ from: "2026-10-01", to: "2026-10-01", label: "" }), {
    from: "2026-09-30T18:30:00.000Z",
    to: "2026-10-01T18:30:00.000Z",
  });
});

test("the When drop-down's quick choices", () => {
  assert.deepEqual(readRange({ when: "last-7" }, "2026-12-01"), { from: "2026-11-25", to: "2026-12-01", label: "Last 7 days", when: "last-7" });
  assert.equal(readRange({ when: "last-month" }, "2026-01-15")?.from, "2025-12-01");
  assert.equal(readRange({ when: "this-year" }, "2026-12-01")?.to, "2026-12-31");
  assert.equal(readRange({ when: "winter" }, "2026-12-01")?.label, "Winter 2026–27");
  // "Choose dates" uses From and To; on its own it's no filter.
  assert.equal(readRange({ when: "dates" }, "2026-12-01"), null);
  assert.equal(readRange({ when: "dates", from: "2026-10-01", to: "2026-10-05" }, "2026-12-01")?.to, "2026-10-05");
  // Links between tabs keep the quick choice rather than fixed dates.
  assert.deepEqual(rangeParams(readRange({ when: "summer" }, "2026-12-01")), { when: "summer" });
  assert.deepEqual(rangeParams(readRange({ from: "2026-10-01", to: "2026-10-05" }, "2026-12-01")), { when: "dates", from: "2026-10-01", to: "2026-10-05" });
});

test("a season over several years", () => {
  // On 1 Dec 2026: the last 3 summers are 2026, 2025 and 2024, as separate stretches.
  const r = readRange({ when: "summer-years", years: "3" }, "2026-12-01")!;
  assert.deepEqual(r.spans, [
    { from: "2026-03-01", to: "2026-06-30" },
    { from: "2025-03-01", to: "2025-06-30" },
    { from: "2024-03-01", to: "2024-06-30" },
  ]);
  assert.equal(r.label, "Summers 2024–2026 (3 years)");
  assert.deepEqual(rangeParams(r), { when: "summer-years", years: "3" });
  // Winters cross the new year, and February's end follows leap years.
  const w = readRange({ when: "winter-years", years: "2" }, "2026-12-01")!;
  assert.deepEqual(w.spans, [
    { from: "2026-11-01", to: "2027-02-28" },
    { from: "2025-11-01", to: "2026-02-28" },
  ]);
  assert.equal(readRange({ when: "winter-years", years: "4" }, "2026-12-01")!.spans![3].to, "2024-02-29"); // winter 2023–24
  // The number is kept between 1 and 20; one year is just that season.
  assert.equal(readRange({ when: "monsoon-years", years: "99" }, "2026-12-01")!.spans!.length, 20);
  assert.equal(readRange({ when: "monsoon-years", years: "1" }, "2026-12-01")!.label, "Monsoon 2026");
  // Each stretch becomes exact India times for the database.
  assert.equal(instants(r).spans?.[2].from, "2024-02-29T18:30:00.000Z");
});

test("searching by kind words", () => {
  assert.deepEqual(kindsInSearch("fungus"), ["fungi"]);
  assert.deepEqual(kindsInSearch("Mushrooms near the gate"), ["fungi"]);
  assert.deepEqual(kindsInSearch("snake"), ["reptiles"]);
  assert.deepEqual(kindsInSearch("tiger"), []);
  assert.deepEqual(kindsInSearch("moth"), ["butterflies"]);
  assert.deepEqual(kindsInSearch("old tree"), ["trees"]);
  assert.deepEqual(kindsInSearch("grass"), ["plants"]);
});

test("guessing a creation's language from its script", () => {
  assert.equal(guessLanguage("बाघ ने पानी पिया"), "hi");
  assert.equal(guessLanguage("The tiger drank"), "en");
  assert.equal(languageLabel("hi"), "हिंदी");
  assert.equal(languageLabel(null), null);
});

test("Curiosity questions find their own topics", () => {
  assert.deepEqual(suggestTopics("Why do langurs and chital stay together?"), ["animals"]);
  assert.deepEqual(suggestTopics("When do barasingha fawns drop?"), ["breeding"]);
  assert.deepEqual(suggestTopics("Which alarm call means a tiger, not a leopard?"), ["calls"]);
  assert.deepEqual(suggestTopics("Whose pugmark is this, leopard or young tiger?"), ["signs"]);
  assert.deepEqual(suggestTopics("बाघ शिकार कैसे करता है?"), ["feeding"]);
  assert.deepEqual(suggestTopics("My grandmother said owls bring bad luck"), ["stories"]);
  assert.deepEqual(suggestTopics("What is the diet of a sloth bear?"), ["feeding"]); // "diet" is not "die"
  assert.deepEqual(suggestTopics("Why is the sky blue?"), ["behaviour"]); // nothing matched
});
