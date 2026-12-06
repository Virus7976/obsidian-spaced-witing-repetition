import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { counts, DAY, intervalDays, newCard, orderAll, pickSession, preview, review, shortDays, daysLabel } from "../src/fsrs";
import { customKinds, KINDS, pickPrompt, remember, WORD_KINDS } from "../src/prompts";
import { answerRegion, cut, forAi, headingLine, noteBody, questionBlock, removeEmptyBlock, safeName, sectionUnder } from "../src/text";
import { fromAppCard, itemText, mergeItems, obsiRoot, ownSyncFile, parseCards, parseSync, reviewedWord, SYNC_FILE } from "../src/obsi";
import { parseCheck, rankModels } from "../src/ai";
import { addressProblem } from "../src/safety";
import { mergeData, DEFAULT_SETTINGS, type Settings } from "../src/settings";
import { inFolders, notePath, tagOf } from "../src/vaultParts";
import { compareVersions } from "../src/whatsNew";
import { TFile } from "./obsidian-stub";

const T0 = Date.UTC(2026, 11, 6, 12);

test("FSRS: a new card, graded Good, waits a few days; Easy waits longer; Again one day", () => {
	const c = newCard(T0);
	const p = preview(c, T0, 0.9, 365);
	assert.equal(p[1], 1);
	assert.ok(p[3] >= 2 && p[3] <= 5, "good " + p[3]);
	assert.ok(p[4] > p[3]);
	assert.ok(p[2] <= p[3]);
});

test("FSRS: good reviews on time make the gap grow; a lapse makes it fall", () => {
	let c = review(newCard(T0), 3, T0, 0.9, 3650);
	const gaps: number[] = [];
	for (let i = 0; i < 5; i++) {
		const at = c.due;
		c = review(c, 3, at, 0.9, 3650);
		gaps.push(Math.round((c.due - at) / DAY));
	}
	for (let i = 1; i < gaps.length; i++) assert.ok(gaps[i] > gaps[i - 1], gaps.join(","));
	const before = c.stability;
	const lapsed = review(c, 1, c.due, 0.9, 3650);
	assert.ok(lapsed.stability < before);
	assert.equal(lapsed.lapses, 1);
	assert.equal(Math.round((lapsed.due - c.due) / DAY) >= 1, true);
});

test("FSRS: the longest gap is kept, and higher recall means shorter gaps", () => {
	assert.equal(intervalDays(10000, 0.9, 30), 30);
	assert.ok(intervalDays(20, 0.95, 365) < intervalDays(20, 0.85, 365));
	assert.equal(intervalDays(20, 0.9, 365), 20);
});

test("FSRS: review never changes the card it is given", () => {
	const c = newCard(T0);
	const copy = JSON.stringify(c);
	review(c, 4, T0, 0.9, 365);
	assert.equal(JSON.stringify(c), copy);
});

test("session: due topics first, most overdue first, then new ones; same day same picks", () => {
	const due = (days: number) => ({ ...newCard(0), reps: 2, stability: 3, due: T0 - days * DAY, last: T0 - 10 * DAY });
	const items = [
		{ path: "a", card: due(1) },
		{ path: "b", card: due(5) },
		{ path: "c", card: { ...due(0), due: T0 + DAY } },
		{ path: "n1", card: undefined },
		{ path: "n2", card: undefined },
		{ path: "n3", card: undefined },
	];
	const p = pickSession(items, T0, 3, 7).map((i) => i.path);
	assert.deepEqual(p.slice(0, 2), ["b", "a"]);
	assert.ok(p[2].startsWith("n"));
	assert.deepEqual(pickSession(items, T0, 3, 7), pickSession(items, T0, 3, 7));
	assert.deepEqual(counts(items, T0), { due: 2, fresh: 3 });
	assert.equal(pickSession(items, T0, 0, 1).length, 0);
});

test("prompts: never the same kind twice in a row, and connect needs another topic", () => {
	let recent: string[] = [];
	let last = "";
	for (let i = 0; i < 200; i++) {
		const p = pickPrompt("Entropy", KINDS, recent, ["Energy"]);
		assert.notEqual(p.kind, last);
		assert.ok(p.text.includes("Entropy"));
		if (p.kind === "connect") assert.equal(p.other, "Energy");
		last = p.kind;
		recent = remember(recent, p.kind);
	}
	for (let i = 0; i < 50; i++) assert.notEqual(pickPrompt("Entropy", KINDS, [], []).kind, "connect");
	const seen = new Set<string>();
	for (let i = 0; i < 300; i++) seen.add(pickPrompt("x", KINDS, [], ["y"]).kind);
	assert.equal(seen.size, KINDS.length);
});

test("prompts: one kind only still works; your own prompts get the topic", () => {
	assert.equal(pickPrompt("X", [KINDS[0]], ["explain"], []).kind, "explain");
	const own = customKinds("Teach {topic} in 3 steps.\n\nWhat would break without it?\n");
	assert.equal(own.length, 2);
	assert.equal(pickPrompt("Gravity", [own[1]], [], []).text, "Gravity: What would break without it?");
	assert.equal(pickPrompt("Gravity", [], [], []).kind, "explain");
	assert.ok(pickPrompt("ephemeral", WORD_KINDS, [], []).text.includes("“ephemeral”"));
});

test("text: front matter and comments go; long text is cut at a sentence", () => {
	const md = "---\ntags: [write]\n---\nFirst. %%hidden%% Second.\n<!-- x -->";
	assert.equal(noteBody(md), "First.  Second.");
	assert.ok(!forAi("A [[Page|shown]] and ![[img.png]] and [x](http://y)", 100).includes("img"));
	assert.equal(forAi("A [[Page|shown]] link", 100), "A shown link");
	const long = "One two three. ".repeat(50);
	const c = cut(long, 100);
	assert.ok(c.length <= 101 && c.endsWith("…"));
	assert.equal(safeName('a/b: c?'), "a-b- c-");
});

test("note: what you wrote under a question is found, with your own headings", () => {
	const q = questionBlock("Explain  Entropy\nin your own words.", "[[Entropy]]");
	assert.equal(q, "> [!question] Explain Entropy in your own words.\n> [[Entropy]]\n\n");
	const marker = q.split("\n")[0];
	const note = "# My day\n\nSome text.\n\n" + q + "## Entropy\nDisorder grows.\n- in a closed system\n\n" + questionBlock("Next one", "[[X]]") + "Other answer";
	assert.equal(answerRegion(note, marker), "## Entropy\nDisorder grows.\n- in a closed system");
	assert.equal(answerRegion(note, "> [!question] Next one"), "Other answer");
	assert.equal(answerRegion(note, "> [!question] Not there"), "");
	// The same question twice: the last one counts.
	assert.equal(answerRegion(q + "old\n\n" + q + "new", marker), "new");
	assert.equal(answerRegion(note.replace(/\n/g, "\r\n"), marker).split(/\r?\n/)[1], "Disorder grows.");
});

test("note: Skip takes an empty question out, and never one with an answer", () => {
	const q = questionBlock("Explain Entropy.", "[[Entropy]]");
	const marker = q.split("\n")[0];
	assert.equal(removeEmptyBlock("# Day\n\n" + q, marker), "# Day\n");
	assert.equal(removeEmptyBlock(q, marker), "");
	const kept = "# Day\n\n" + q + "I wrote this.";
	assert.equal(removeEmptyBlock(kept, marker), kept);
	const next = questionBlock("Next", "[[X]]") + "answer";
	assert.equal(removeEmptyBlock("# Day\n\n" + q + next, marker), "# Day\n\n" + next);
});

test("note: a note a day and a note a topic", () => {
	const topic = { id: "Physics/Entropy.md", title: "Entropy", file: new TFile("Physics/Entropy.md"), obsi: null } as never;
	const s: Settings = { ...DEFAULT_SETTINGS, saveFolder: "Writing/Answers", dayFormat: "YYYY/YYYY-MM-DD" };
	assert.equal(notePath({ ...s, writeIn: "day" }, topic), "Writing/Answers/2026/2026-12-06.md");
	assert.equal(notePath({ ...s, writeIn: "topic" }, topic), "Writing/Answers/Entropy.md");
	assert.equal(notePath({ ...s, writeIn: "open" }, topic), null);
	assert.equal(compareVersions("0.2.0", "0.1.10"), 1);
	assert.equal(compareVersions("0.1.1", "0.1.1"), 0);
});

test("AI: the answer is read safely; bad answers are null", () => {
	assert.deepEqual(parseCheck('Sure! {"grade": 3, "right": ["a", 5, ""], "missed": ["b","c","d","e"]}'), { grade: 3, right: ["a"], missed: ["b", "c", "d"] });
	assert.equal(parseCheck('{"grade": 9}'), null);
	assert.equal(parseCheck("no json"), null);
	assert.equal(parseCheck("{bad json}"), null);
	assert.equal(parseCheck('{"grade": "2"}')?.grade, 2);
	assert.equal(rankModels([{ id: "o3-pro" }, { id: "gpt-4.1-mini" }, { id: "text-embedding-3" }])[0].id, "gpt-4.1-mini");
});

test("AI: a key never goes over plain http to another computer", () => {
	assert.equal(addressProblem("https://api.anthropic.com/v1", true), null);
	assert.equal(addressProblem("http://127.0.0.1:11434/v1", false), null);
	assert.notEqual(addressProblem("http://example.com/v1", true), null);
	assert.notEqual(addressProblem("http://192.168.1.4:11434/v1", true), null);
	assert.equal(addressProblem("http://192.168.1.4:11434/v1", false), null);
});

test("settings: old or broken data still loads", () => {
	const d = mergeData({ settings: { tag: "learn", kinds: { child: false }, ai: { provider: "nope" } } });
	assert.deepEqual(d.settings.tags, ["learn"]);
	assert.deepEqual(mergeData({ settings: { tags: ["#Write", "write", "two words", "idea"] } }).settings.tags, ["write", "idea"]);
	assert.deepEqual(mergeData({ settings: { tags: [] } }).settings.tags, ["write"]);
	assert.equal(d.settings.kinds.child, false);
	assert.equal(d.settings.kinds.explain, true);
	assert.equal(d.settings.ai.provider, "openrouter");
	assert.equal(d.settings.obsiPerSession, 1);
	assert.equal(d.settings.writeIn, "open");
	assert.equal(mergeData({ settings: { saveTo: "topic" } }).settings.writeIn, "topic");
	assert.deepEqual(mergeData(null).cards, {});
	// 0.2: the simple list is the default, also for old installs. Guided stays when chosen.
	assert.equal(mergeData(null).settings.style, "simple");
	assert.equal(mergeData({ settings: { style: "guided" } }).settings.style, "guided");
	assert.equal(mergeData({ settings: { style: "odd" } }).settings.style, "simple");
	assert.equal(tagOf(" ##Write "), "#write");
});

test("Obsi: sync files merge, the newest change wins, removed words go", () => {
	const a = JSON.stringify({ v: 1, items: { Ephemeral: { at: 10, data: { word: "ephemeral", meaning: "short-lived", context: "An ephemeral joy.", source: "Dune", status: "learning", at: 10 } }, gone: { at: 5, data: { word: "gone", at: 5 } } }, gone: {} });
	const b = JSON.stringify({ v: 1, items: { ephemeral: { at: 20, data: { word: "ephemeral", meaning: "lasting a short time", status: "mastered", at: 20 } }, card1: { at: 3, data: { word: "What is ATP?", meaning: "Cell energy", kind: "card" } } }, gone: { gone: 9 } });
	const items = parseSync([a, b, "not json"]);
	assert.equal(items.length, 2);
	const e = items.find((i) => i.id === "obsi:ephemeral");
	assert.equal(e?.meaning, "lasting a short time");
	assert.equal(e?.known, true);
	assert.equal(items.find((i) => i.kind === "card")?.word, "What is ATP?");
	assert.ok(SYNC_FILE.test("Obsi/ObsiRead/Sync/vocabulary-20409300.json"));
	assert.ok(!SYNC_FILE.test("Obsi/ObsiRead/Sync/library-20409300.json"));
	assert.equal(obsiRoot("Obsi/ObsiRead/Sync/vocabulary-1.json"), "Obsi");
	assert.equal(obsiRoot("Apps/Obsi/ObsiRead/Sync/vocabulary-1.json"), "Apps/Obsi");
});

test("Obsi: Cards.md is read like the apps read it", () => {
	const md = "---\ntags: x\n---\n# Cards\n- Mitochondria :: The cell's power plant\n> The unexamined life is not worth living.\n— Socrates\n```\nNot :: a card\n```\nbad line";
	const c = parseCards(md);
	assert.equal(c.length, 2);
	assert.deepEqual([c[0].kind, c[0].word, c[0].meaning], ["card", "Mitochondria", "The cell's power plant"]);
	assert.deepEqual([c[1].kind, c[1].source], ["quote", "Socrates"]);
	assert.ok(itemText(c[1]).includes("— Socrates"));
	assert.equal(mergeItems(c, c).length, 2);
});

test("Obsi: the real vocabulary files parse (read only)", () => {
	// Set SW_OBSI_DIR to a vault's Obsi folder to check real files. It only reads them.
	const root = process.env.SW_OBSI_DIR ?? "";
	if (!root || !fs.existsSync(root)) return;
	const texts: string[] = [];
	for (const app of fs.readdirSync(root)) {
		const dir = path.join(root, app, "Sync");
		if (!fs.existsSync(dir)) continue;
		for (const f of fs.readdirSync(dir)) if (f.startsWith("vocabulary-")) texts.push(fs.readFileSync(path.join(dir, f), "utf8"));
	}
	const items = parseSync(texts);
	assert.ok(items.length > 0);
	for (const i of items) assert.ok(i.word && i.id.startsWith("obsi:"));
});

test("text: a heading for each thing, and what is under it", () => {
	const note = "# Thursday\n\n## Opportunity cost\nWhat you give up.\n### More\nTime too.\n\n## Entropy\nMess goes up.\n";
	const lines = note.split("\n");
	assert.equal(headingLine(lines, "opportunity COST"), 2);
	assert.equal(headingLine(lines, "Compound interest"), -1);
	assert.equal(sectionUnder(note, "Opportunity cost"), "What you give up.\n### More\nTime too.");
	assert.equal(sectionUnder(note, "Entropy"), "Mess goes up.");
	assert.equal(sectionUnder(note, "Nothing"), "");
});

test("folders: a note in an added folder is a topic, at any depth", () => {
	assert.equal(inFolders("Notes/Physics/Entropy.md", ["Notes"]), true);
	assert.equal(inFolders("Notebook/x.md", ["Notes"]), false);
	assert.equal(inFolders("x.md", ["/"]), false);
	assert.deepEqual(mergeData({ settings: { folders: ["A", 3, " "] } }).settings.folders, ["A"]);
});

test("Obsi sync: the apps' schedule comes in, a checked word goes out", () => {
	const sync = JSON.stringify({ v: 1, device: "phone", at: 1, items: { ephemeral: { at: 50, data: { word: "ephemeral", status: "learning", meaning: "short", at: 50, knewIt: 2, card: { id: "vocab:ephemeral", due: 5000, step: 2, stability: 4, difficulty: 6, lastAt: 40, state: 2, lapses: 1 } } } }, gone: {} });
	const [w] = parseSync([sync]);
	assert.equal(w.card?.stability, 4);
	const theirs = fromAppCard(w.card, 100);
	assert.deepEqual(theirs, { stability: 4, difficulty: 6, due: 5000, last: 40, reps: 2, lapses: 1, recent: [] });
	assert.equal(fromAppCard(undefined, 1), null);
	assert.equal(fromAppCard({ lastAt: 5, dropped: true }, 1), null);

	const after = reviewedWord(w, { stability: 9, difficulty: 5.5, due: 9000, last: 200, reps: 3, lapses: 1, recent: [] }, true, 200);
	const card = after.card as Record<string, unknown>;
	assert.equal(after.at, 200);
	assert.equal(after.knewIt, 3);
	assert.equal(after.meaning, "short");
	assert.equal(card.step, 3);
	assert.equal(card.due, 9000);
	assert.equal(card.lastAt, 200);
	assert.equal(card.state, 2);
	assert.equal(card.chosen, true);

	// Our own file: other words stay, this one is put in, and the apps read it as newest.
	const file1 = ownSyncFile(null, "swabc", after, 200);
	const file2 = ownSyncFile(file1, "swabc", { ...after, word: "laconic" }, 300);
	const j = JSON.parse(file2) as { device: string; items: Record<string, { at: number }> };
	assert.equal(j.device, "swabc");
	assert.deepEqual(Object.keys(j.items).sort(), ["ephemeral", "laconic"]);
	const merged = parseSync([sync, file2]);
	assert.equal(merged.find((m) => m.word === "ephemeral")?.card?.lastAt, 200);
});

test("orderAll: due first, then new, then later ones when asked", () => {
	const now = 100 * DAY;
	const c = (due: number) => ({ ...newCard(0), reps: 1, stability: 3, due });
	const items = [
		{ path: "later", card: c(now + 5 * DAY) },
		{ path: "new", card: undefined },
		{ path: "due-old", card: c(now - 3 * DAY) },
		{ path: "due-new", card: c(now - DAY) },
		{ path: "soon", card: c(now + DAY) },
	];
	assert.deepEqual(orderAll(items, now, 1, true).map((i) => i.path), ["due-old", "due-new", "new", "soon", "later"]);
	assert.deepEqual(orderAll(items, now, 1, false).map((i) => i.path), ["due-old", "due-new", "new"]);
	assert.equal(mergeData({ settings: { show: "all" } }).settings.show, "all");
	assert.equal(mergeData(null).settings.show, "few");
});
