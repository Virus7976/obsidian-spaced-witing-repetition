import { parseWordNote, pickMeaning, readWordNote, wordFileName, wordNoteReference, wordNoteText } from "../src/wordNotes";
import { trimQuote, wholeMeaning } from "../src/text";
import { parseDictEntry, wordAt } from "../src/explainWord";
import { BUILT_IN, datamuseWords, nameWords, parseEmojibase, suggestEmojis } from "../src/emoji";
import { colorRemovals, checkKey, colorByParagraph, colorWords, markQuotes, usesIn, worstPerWord } from "../src/wordCheck";
import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import {
	answer,
	appRandom,
	counts,
	DAY,
	dayEnd,
	isMissed,
	interval,
	javaHash,
	MINUTE,
	newCard,
	orderAll,
	pickSession,
	preview,
	sharedCard,
	shortDays,
	daysLabel,
	upgradeCard,
	type CardState,
} from "../src/fsrs";
import {
	appendCard,
	appendCloze,
	appendQuote,
	clozeParts,
	joinMeaning,
	pointsTo,
	wordsIn,
	dictionaryWords,
	editDistance,
	findAdded,
	firstMeaning,
	hideAsCloze,
	looseMatch,
	newWord,
} from "../src/cards";
import { FUZZY_FILE, fuzzySince, fuzzyTimes, markWritten, mergeSyncTexts, stillFuzzy, parsePicked, PICKED_FILE, putInSyncFile, REVIEW_FILE, topicsFile, TOPICS_FILE } from "../src/share";
import { customKinds, KINDS, pickPrompt, remember, WORD_KINDS } from "../src/prompts";
import {
	answerRegion,
	cut,
	forAi,
	hashId,
	headingLine,
	noteBody,
	plainText,
	questionBlock,
	removeEmptyBlock,
	safeName,
	sectionUnder,
	splitHeadings,
	imageEmbeds,
	exampleNote,
	templateNote,
	fillTemplate,
	topicFor,
	headingFits,
	topicName,
	shortName,
	cleanName,
} from "../src/text";
import { answerText, fromAppCard, itemText, itemTitle, quoteOf, mergeItems, obsiRoot, parseCards, removeFromCards, parseSync, reviewedWord, SYNC_FILE } from "../src/obsi";
import { parseCheck, parseWordChecks, rankModels, shortWhy, splitEmojis, wordItems } from "../src/ai";
import { addressProblem } from "../src/safety";
import { mergeData, DEFAULT_SETTINGS, type Settings } from "../src/settings";
import { inFolders, notePath, tagOf } from "../src/vaultParts";
import { compareVersions } from "../src/whatsNew";
import { TFile } from "./obsidian-stub";

const T0 = Date.UTC(2026, 11, 6, 12);

test("FSRS: the apps' answer rules: learning steps of 1 and 10 minutes, then review", () => {
	const id = "vocab:ephemeral";
	const a = answer(undefined, id, 3, T0);
	assert.deepEqual([a.state, a.learnStep, a.due - T0, a.step], [1, 1, 10 * MINUTE, 0]);
	assert.equal(a.firstAt, T0);
	const wrong = answer(undefined, id, 1, T0);
	assert.deepEqual([wrong.state, wrong.learnStep, wrong.due - T0], [1, 0, MINUTE]);
	// The same numbers the apps give (checked against obsi-core ReviewCards.kt).
	const b = answer(a, id, 3, T0 + 10 * MINUTE);
	assert.deepEqual([b.state, b.step, b.learnStep], [2, 1, 0]);
	assert.equal(Math.round(b.stability * 10000) / 10000, 2.3065);
	assert.equal(Math.round((b.due - (T0 + 10 * MINUTE)) / DAY), 2);
	const lapse = answer(b, id, 1, b.due);
	assert.deepEqual([lapse.state, lapse.lapses, lapse.due - b.due], [3, 1, 10 * MINUTE]);
	assert.ok(lapse.stability < b.stability);
	const back = answer(lapse, id, 3, lapse.due);
	assert.deepEqual([back.state, back.step], [2, 2]);
});

test("FSRS: right answers on time make the gap grow; answer never changes its card", () => {
	let c = answer(answer(undefined, "x", 3, T0), "x", 3, T0 + 10 * MINUTE);
	const gaps: number[] = [];
	for (let i = 0; i < 5; i++) {
		const at = c.due;
		c = answer(c, "x", 3, at);
		gaps.push(Math.round((c.due - at) / DAY));
	}
	for (let i = 1; i < gaps.length; i++) assert.ok(gaps[i] > gaps[i - 1], gaps.join(","));
	const copy = JSON.stringify(c);
	answer(c, "x", 1, c.due);
	assert.equal(JSON.stringify(c), copy);
	assert.equal(interval(10), 10);
	const p = preview(undefined, "x", T0);
	assert.equal(Math.round(p[1] * 24 * 60), 1);
	assert.equal(Math.round(p[3] * 24 * 60), 10);
	assert.equal(shortDays(p[3]), "10m");
	assert.equal(daysLabel(p[1]), "1 minute");
});

test("FSRS: the fuzz seed is the same as Java's Random", () => {
	assert.equal(javaHash("hello"), 99162322);
	assert.equal(javaHash(""), 0);
	const r = appRandom("vocab:ephemeral", T0);
	assert.ok(r >= 0 && r < 1);
	assert.equal(appRandom("vocab:ephemeral", T0), r);
});

test("FSRS: old saved cards become the apps' card shape", () => {
	const old = upgradeCard("Notes/A.md", { stability: 12, difficulty: 6, due: T0, last: T0 - 12 * DAY, reps: 3, lapses: 1, recent: ["explain"] });
	assert.deepEqual([old.id, old.state, old.step, old.lastAt, old.stability, old.lapses], ["Notes/A.md", 2, 3, T0 - 12 * DAY, 12, 1]);
	assert.deepEqual(old.recent, ["explain"]);
	const fresh = upgradeCard("B", { reps: 0, due: 5 });
	assert.equal(fresh.state, 0);
	const kept = upgradeCard("C", { ...newCard("C", 1), state: 1, learnStep: 1, due: 99 });
	assert.deepEqual([kept.state, kept.learnStep, kept.due], [1, 1, 99]);
	assert.equal(mergeData({ cards: { X: { reps: 2, stability: 3, due: 1, last: 1 } } }).cards.X.state, 2);
	assert.equal("recent" in sharedCard(old, "z"), false);
	assert.equal(sharedCard(old, "z").id, "z");
});

test("session: due topics first, most overdue first, then new ones; same day same picks", () => {
	const due = (days: number): CardState => ({ ...newCard("d", 0), state: 2, step: 2, stability: 3, due: T0 - days * DAY, lastAt: T0 - 10 * DAY });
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
	assert.equal(safeName("a/b: c?"), "a-b- c-");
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
	assert.deepEqual(parseCheck('Sure! {"grade": 3, "right": ["a", 5, ""], "missed": ["b","c","d","e"]}'), { grade: 3, right: ["a"], missed: ["b", "c", "d"], wrong: [], unclear: [] });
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
	const a = JSON.stringify({
		v: 1,
		items: {
			Ephemeral: { at: 10, data: { word: "ephemeral", meaning: "short-lived", context: "An ephemeral joy.", source: "Dune", status: "learning", at: 10 } },
			gone: { at: 5, data: { word: "gone", at: 5 } },
		},
		gone: {},
	});
	const b = JSON.stringify({
		v: 1,
		items: {
			ephemeral: { at: 20, data: { word: "ephemeral", meaning: "lasting a short time", status: "mastered", at: 20 } },
			card1: { at: 3, data: { word: "What is ATP?", meaning: "Cell energy", kind: "card" } },
		},
		gone: { gone: 9 },
	});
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
	const sync = JSON.stringify({
		v: 1,
		device: "phone",
		at: 1,
		items: {
			ephemeral: {
				at: 50,
				data: {
					word: "ephemeral",
					status: "learning",
					meaning: "short",
					at: 50,
					knewIt: 2,
					card: { id: "vocab:ephemeral", due: 5000, step: 2, stability: 4, difficulty: 6, lastAt: 40, state: 2, lapses: 1 },
				},
			},
		},
		gone: {},
	});
	const [w] = parseSync([sync]);
	const theirs = fromAppCard(w.card);
	assert.deepEqual([theirs?.id, theirs?.stability, theirs?.lastAt, theirs?.state, theirs?.step], ["vocab:ephemeral", 4, 40, 2, 2]);
	assert.equal(fromAppCard(undefined), null);
	assert.equal(fromAppCard({ lastAt: 5, dropped: true }), null);

	const next = answer(theirs!, "vocab:ephemeral", 3, 200);
	const after = reviewedWord(w, { ...next, recent: ["x"] }, true, 200);
	const card = after.card as Record<string, unknown>;
	assert.equal(after.at, 200);
	assert.equal(after.knewIt, 3);
	assert.equal(after.meaning, "short");
	assert.deepEqual([card.id, card.step, card.lastAt, card.state], ["vocab:ephemeral", 3, 200, 2]);
	assert.equal("recent" in card, false);

	// Our own file: other words stay, this one is put in, and the apps read it as newest.
	const file1 = putInSyncFile(null, "swabc", { ephemeral: { at: 200, data: after } }, 200);
	const file2 = putInSyncFile(file1, "swabc", { laconic: { at: 300, data: { ...after, word: "laconic" } } }, 300);
	const j = JSON.parse(file2) as { device: string; name: string; items: Record<string, { at: number }> };
	assert.deepEqual([j.device, j.name], ["swabc", "Spaced Writing"]);
	assert.deepEqual(Object.keys(j.items).sort(), ["ephemeral", "laconic"]);
	const merged = parseSync([sync, file2]);
	assert.equal(merged.find((m) => m.word === "ephemeral")?.card?.lastAt, 200);
});

test("share: newest wins per id, and a removal at or after it takes it away", () => {
	const a = JSON.stringify({ v: 1, device: "p1", at: 1, items: { x: { at: 10, data: { n: 1 } }, y: { at: 5, data: { n: 1 } } }, gone: {} });
	const b = JSON.stringify({ v: 1, device: "p2", at: 1, items: { x: { at: 20, data: { n: 2 } } }, gone: { y: 5 } });
	const m = mergeSyncTexts([a, b, "{bad"]);
	assert.deepEqual(m.get("x"), { at: 20, data: { n: 2 } });
	assert.equal(m.has("y"), false);
	assert.ok(TOPICS_FILE.test("Obsi/Spaced Writing/Sync/topics-sw12ab34.json"));
	assert.ok(REVIEW_FILE.test("Obsi/ObsiRead/Sync/review-phone1.json"));
	assert.ok(PICKED_FILE.test("Obsi/ObsiRead/Review/picked-phone1.json"));
	assert.ok(!PICKED_FILE.test("Obsi/ObsiRead/Sync/picked-phone1.json"));
});

test("share: the topics file keeps change times, and marks removed topics", () => {
	const t = (title: string) => ({ id: "A.md", title, text: "Plain words.", path: "A.md", vault: "V", card: null });
	const one = topicsFile({ known: {}, gone: {} }, { "A.md": t("A"), "B.md": { ...t("B"), id: "B.md", path: "B.md" } }, "sw1", 100, hashId);
	const j1 = JSON.parse(one.text) as { v: number; device: string; name: string; at: number; items: Record<string, { at: number; data: { id: string } }>; gone: Record<string, number> };
	assert.deepEqual([j1.v, j1.device, j1.name, j1.at], [1, "sw1", "Spaced Writing", 100]);
	assert.equal(j1.items["A.md"].at, 100);
	assert.equal(one.changed, true);
	// Same data later: same times, nothing changed.
	const two = topicsFile(one.state, { "A.md": t("A"), "B.md": { ...t("B"), id: "B.md", path: "B.md" } }, "sw1", 200, hashId);
	assert.equal(two.changed, false);
	assert.equal((JSON.parse(two.text) as typeof j1).items["A.md"].at, 100);
	// A changes, B goes.
	const three = topicsFile(two.state, { "A.md": t("A2") }, "sw1", 300, hashId);
	const j3 = JSON.parse(three.text) as typeof j1;
	assert.equal(j3.items["A.md"].at, 300);
	assert.equal(j3.items["B.md"], undefined);
	assert.equal(j3.gone["B.md"], 300);
	assert.equal(plainText("---\ntags: x\n---\n# Head\n- **Bold** and ==mark== [[Link|shown]] #tag\n> quote", 600), "Head Bold and mark shown tag quote");
	assert.ok(plainText("word ".repeat(400), 600).length <= 600);
});

test("share: highlights picked in the apps, with their schedules", () => {
	const picked = JSON.stringify({
		v: 1,
		app: "ObsiRead",
		device: "p1",
		at: 1,
		items: [
			{ id: "h1", text: "  The map is not\nthe territory. ", note: "Korzybski", title: "Science and Sanity", place: "ch. 4", about: " Korzybski  speaks.\nIt matters. ", created: 1 },
			{ id: "", text: "no id" },
			{ id: "h2", text: "" },
		],
	});
	const again = JSON.stringify({ v: 1, app: "ObsiRead", device: "p2", at: 2, items: [{ id: "h1", text: "dup" }] });
	const items = parsePicked([picked, again, "nope"], "ObsiRead");
	assert.equal(items.length, 1);
	const h = items[0];
	assert.deepEqual(
		[h.id, h.kind, h.word, h.meaning, h.source, h.context, h.hid, h.folder],
		["hl:ObsiRead:h1", "highlight", "The map is not the territory.", "Korzybski", "Science and Sanity", "ch. 4", "h1", "ObsiRead"],
	);
	assert.ok(itemText(h).includes("Science and Sanity"));
	// The apps' AI context shows with the quote, in the check and when you open it.
	assert.equal(h.about, "Korzybski speaks. It matters.");
	assert.ok(itemText(h).includes("**Context:** Korzybski speaks. It matters."));
	assert.equal(answerText(h), "Korzybski\n\n**Context:** Korzybski speaks. It matters.\n\n— Science and Sanity, ch. 4");
	// No about: nothing extra.
	const bare = parsePicked([JSON.stringify({ items: [{ id: "h9", text: "x y z", about: "" }] })], "ObsiTube")[0];
	assert.equal(bare.about, undefined);
	assert.ok(!itemText(bare).includes("Context"));
	// Its review card goes out keyed by the highlight id.
	const card = sharedCard(answer(undefined, "h1", 3, T0), "h1");
	const out = JSON.parse(putInSyncFile(null, "sw1", { h1: { at: T0, data: card } }, T0)) as { items: Record<string, { at: number; data: { id: string; state: number } }> };
	assert.deepEqual([out.items.h1.data.id, out.items.h1.data.state], ["h1", 1]);
});

test("orderAll: a card you missed comes before the other due ones", () => {
	const now = 100 * DAY;
	const c = (due: number): CardState => ({ ...newCard("c", 0), state: 2, step: 1, stability: 3, lastAt: due - 3 * DAY, due });
	const wrong = answer(c(now - DAY), "w", 1, now - 60 * 1000);
	const fuzzy = answer(c(now - DAY), "f", 2, now - 60 * 1000);
	const good = answer(c(now - DAY), "g", 3, now - 60 * 1000);
	assert.ok(isMissed(wrong) && !isMissed(fuzzy) && !isMissed(good));
	assert.ok(fuzzy.due < good.due, "Fuzzy comes back sooner than Got it");
	assert.ok(wrong.due - now < 15 * 60 * 1000, "a miss comes back in minutes");
	const items = [
		{ path: "due-old", card: c(now - 3 * DAY) },
		{ path: "missed", card: wrong },
	];
	assert.deepEqual(orderAll(items, dayEnd(now), 1, false).map((i) => i.path), ["missed", "due-old"]);
});

test("orderAll: due first, then new, then later ones when asked", () => {
	const now = 100 * DAY;
	const c = (due: number): CardState => ({ ...newCard("c", 0), state: 2, step: 1, stability: 3, due });
	const items = [
		{ path: "later", card: c(now + 5 * DAY) },
		{ path: "new", card: undefined },
		{ path: "due-old", card: c(now - 3 * DAY) },
		{ path: "due-new", card: c(now - DAY) },
		{ path: "soon", card: c(now + DAY) },
	];
	assert.deepEqual(
		orderAll(items, now, 1, true).map((i) => i.path),
		["due-old", "due-new", "new", "soon", "later"],
	);
	assert.deepEqual(
		orderAll(items, now, 1, false).map((i) => i.path),
		["due-old", "due-new", "new"],
	);
	assert.equal(mergeData({ settings: { show: "all" } }).settings.show, "all");
	assert.equal(mergeData(null).settings.show, "few");
	// 0.4 toggles become one toggle a kind.
	const shows = mergeData({ settings: { obsiCards: false, retention: 80 } }).settings;
	assert.deepEqual([shows.shows.card, shows.shows.quote, shows.shows.word, shows.shows.highlight], [false, false, true, true]);
	assert.equal("retention" in shows, false);
});

test("add a card: loose word match, Cards.md lines the apps read, a new word", () => {
	const words = ["ephemeral", "Ephemera", "laconic", "serendipity", "eph"];
	assert.equal(looseMatch("ephemral", words)[0], "ephemeral");
	assert.deepEqual(looseMatch("eph", words).slice(0, 3), ["eph", "Ephemera", "ephemeral"]);
	assert.ok(looseMatch("serendipty", words).includes("serendipity"));
	assert.deepEqual(looseMatch("", words), []);
	assert.deepEqual(looseMatch("xyzzy", words), []);
	assert.equal(editDistance("kitten", "sitting"), 3);

	let md = appendCard("# Cards\n", "What is ATP?", "The cell's\nenergy");
	md = appendQuote(md, "The unexamined life\nis not worth living.", "— Socrates");
	md = appendCard(md, "A :: B", "C");
	assert.equal(md, "# Cards\nWhat is ATP? :: The cell's energy\n\n> The unexamined life\n> is not worth living.\n— Socrates\n\nA : B :: C\n");
	const c = parseCards(md);
	assert.deepEqual(
		c.map((x) => [x.kind, x.word, x.meaning, x.source]),
		[
			["card", "What is ATP?", "The cell's energy", ""],
			["quote", "The unexamined life is not worth living.", "", "Socrates"],
			["card", "A : B", "C", ""],
		],
	);
	assert.equal(appendCard("", "x", "y"), "x :: y\n");

	const w = newWord(" ephemeral ", "short-lived", 5);
	assert.deepEqual([w.word, w.status, w.kind, w.at, w.addedAt, w.meaning], ["ephemeral", "learning", "", 5, 5, "short-lived"]);
	const [p] = parseSync([putInSyncFile(null, "sw1", { ephemeral: { at: 5, data: w } }, 5)]);
	assert.deepEqual([p.kind, p.word, p.meaning, p.known], ["word", "ephemeral", "short-lived", false]);
	assert.equal(firstMeaning([{ word: "ephemeral", defs: ["adj\tlasting a very short time", "n\tx"] }]), "lasting a very short time");
	assert.equal(firstMeaning("nope"), "");
	assert.equal(firstMeaning([{ defs: ["n\t(uncountable) (rare) Transience."] }]), "Transience.");
	assert.deepEqual(dictionaryWords([{ word: "ephemeral", defs: ["adj\tLasting a short time. "] }, { word: "ephemoral", tags: ["f:0"] }, { word: "Ephemeral", defs: ["x\ty"] }, "bad"]), [
		{ word: "ephemeral", meaning: "Lasting a short time." },
	]);
});

test("add a card: a card added with the form is found in the list at once", () => {
	let md = appendCard("", "What is **mitosis**?", "Cell division");
	md = appendQuote(md, "Know thyself", "Socrates");
	md = appendCloze(md, "{{c1::Paris}} is the capital of {{c2::France}}.");
	md = appendCard(md, "chat", "cat", true);
	const items = parseCards(md);
	const found = findAdded(items, ["What is **mitosis**?", "Know thyself", "{{c1::Paris}} is the capital of {{c2::France}}.", "chat", "cat"]);
	assert.deepEqual(
		found.map((o) => o.word),
		["What is mitosis?", "Know thyself", "[…] is the capital of France.", "Paris is the capital of […].", "chat", "cat"],
	);
	assert.deepEqual(findAdded(items, ["not there"]), []);
});

test("cloze: one question each number, hints, and Hide makes the next number", () => {
	const parts = clozeParts("{{c1::Paris}} and {{c1::Lyon}} are in {{c2::France::a country}}.");
	assert.deepEqual(parts, [
		{ n: 1, cue: "[…] and […] are in France.", answer: "Paris, Lyon" },
		{ n: 2, cue: "Paris and Lyon are in [a country].", answer: "France" },
	]);
	const h = hideAsCloze("Paris is in France.", 0, 5);
	assert.equal(h.text, "{{c1::Paris}} is in France.");
	assert.equal(h.at, 13);
	assert.equal(hideAsCloze(h.text, 20, 26).text, "{{c1::Paris}} is in {{c2::France}}.");
	const c = parseCards("- {{c1::Paris}} is the capital of France.\nA :: B :: C\n");
	assert.equal(c[0].meaning, "Paris");
	assert.equal(c[0].context, "Paris is the capital of France.");
	assert.match(itemText(c[0]), /\*\*Paris\*\*/);
	assert.equal(c[1].word, "A");
});

test("reversed: Front ::: Back asks both ways; a plain card does not", () => {
	assert.equal(appendCard("", "chat", "cat", true), "chat ::: cat\n");
	const c = parseCards("chat ::: cat\ndog :: chien\n");
	assert.deepEqual(
		c.map((o) => [o.word, o.meaning]),
		[
			["chat", "cat"],
			["cat", "chat"],
			["dog", "chien"],
		],
	);
	assert.notEqual(c[0].id, c[1].id);
});

test("open a card: only the back shows; Delete takes its lines out of Cards.md", () => {
	const md = "# Cards\n\nchat ::: cat\nThis is a test :: dfdsf\n\n> Know thyself\n— Socrates\n\n![[x.png]] What is this? :: A [[Cat|cat]]\n";
	const c = parseCards(md);
	const test = c.find((o) => o.word === "This is a test")!;
	assert.equal(answerText(test), "dfdsf");
	assert.equal(answerText(c.find((o) => o.kind === "quote")!), "— Socrates");
	const pic = c.find((o) => o.word.includes("x.png"))!;
	assert.equal(pic.word, "![[x.png]] What is this?");
	assert.equal(pic.meaning, "A cat");
	assert.equal(removeFromCards(md, test.id), "# Cards\n\nchat ::: cat\n\n> Know thyself\n— Socrates\n\n![[x.png]] What is this? :: A [[Cat|cat]]\n");
	assert.equal(removeFromCards(md, c.find((o) => o.kind === "quote")!.id), "# Cards\n\nchat ::: cat\nThis is a test :: dfdsf\n\n![[x.png]] What is this? :: A [[Cat|cat]]\n");
	// A two-way card is one line: deleting either question takes the line.
	assert.equal(removeFromCards(md, "obsi:rev:cat")?.includes("chat"), false);
	assert.equal(removeFromCards(md, "obsi:nothing"), null);
	assert.equal(removeFromCards("a :: b\r\nc :: d\r\n", "obsi:a"), "c :: d\r\n");
});

test("meaning: one that only points to another word gets that word's meaning (same rule as the apps)", () => {
	assert.deepEqual(pointsTo("In a didactic manner."), { lead: "In a didactic way", base: "didactic" });
	assert.deepEqual(pointsTo("The quality of being kind."), { lead: "The quality of being kind", base: "kind" });
	assert.deepEqual(pointsTo("in an orderly fashion; neatly"), { lead: "in an orderly way", base: "orderly" });
	assert.deepEqual(pointsTo("In a pedagogical manner, like a pedagogue."), { lead: "In a pedagogical way", base: "pedagogical" });
	assert.equal(pointsTo("Patient self-control; restraint, tolerance."), null);
	assert.equal(pointsTo("In a hurry, people forget things."), null);
	assert.equal(
		joinMeaning("In a didactic way", "Instructive or intended to teach or demonstrate, especially with regard to morality."),
		"In a didactic way: instructive or intended to teach or demonstrate, especially with regard to morality.",
	);
	const w = { id: "obsi:didactically", kind: "word" as const, word: "didactically", meaning: "In a didactic manner.", context: "", source: "", known: false };
	assert.equal(answerText({ ...w, shown: "In a didactic way: instructive." }), "In a didactic way: instructive.");
	assert.equal(answerText(w), "In a didactic manner.");
});

test("check my words: saved words are found in a paragraph, spelled wrong or in another form", () => {
	const p = "By learning the functions of the heart, you hedge your kids against posterety. She spoke didactically. Heat rises.";
	const saved = ["posterity", "didactic", "laconic", "heat", "bona fide", "hedge"];
	assert.deepEqual(wordsIn(p, saved), [
		{ word: "hedge", found: "hedge" },
		{ word: "posterity", found: "posterety" },
		{ word: "didactic", found: "didactically" },
		{ word: "heat", found: "Heat" },
	]);
	assert.deepEqual(wordsIn("A bona fide offer.", saved), [{ word: "bona fide", found: "bona fide" }]);
	assert.deepEqual(wordsIn("Nothing here.", saved), []);
});

test("check my words: AI's answer is read safely, only for the words asked", () => {
	const text =
		'Sure! {"words":[{"word":"Posterity","found":"posterety","right":false,"spelling":"posterity","why":"Posterity means future generations.","example":"We saved the letters for posterity."},{"word":"hack","found":"x","right":true},{"word":"hedge","found":"hedge","right":"true","spelling":"hedge","why":"Fits.","example":"Hedge your bets."}]}';
	assert.deepEqual(parseWordChecks(text, ["posterity", "hedge"]), [
		{
			word: "posterity",
			found: "posterety",
			right: false,
			spelling: "posterity",
			why: "Posterity means future generations.",
			almost: false,
			fix: "",
			instead: "",
			example: "We saved the letters for posterity.",
		},
		{ word: "hedge", found: "hedge", right: true, almost: false, spelling: "", why: "Fits.", fix: "", instead: "", example: "Hedge your bets." },
	]);
	assert.equal(parseWordChecks("no json", ["a"]), null);
	assert.equal(parseWordChecks('{"words":[]}', ["a"]), null);
});

test("check my words: one written word goes to the saved word it fits best", () => {
	assert.deepEqual(wordsIn("Its ephemerality struck me.", ["ephemeral", "ephemerality"]), [{ word: "ephemerality", found: "ephemerality" }]);
	assert.deepEqual(wordsIn("An ephemeral joy, and its ephemerality.", ["ephemeral", "ephemerality"]), [
		{ word: "ephemeral", found: "ephemeral" },
		{ word: "ephemerality", found: "ephemerality" },
	]);
});

test("no waiting: a card due later today is due now; tomorrow's is not", () => {
	const now = new Date(2026, 11, 7, 15, 0).getTime();
	const card = (due: number): CardState => ({ ...newCard(), state: 1, step: 0, due, lastAt: now - 60000, reps: 1 }) as CardState;
	const items = [
		{ path: "tomorrow", card: card(now + 20 * 3600000) },
		{ path: "in10min", card: card(now + 10 * 60000) },
		{ path: "past", card: card(now - 3600000) },
	];
	assert.deepEqual(
		orderAll(items, dayEnd(now), 1, false).map((i) => i.path),
		["past", "in10min"],
	);
	assert.deepEqual(counts(items, dayEnd(now)), { due: 2, fresh: 0 });
	assert.equal(dayEnd(now), new Date(2026, 11, 7, 23, 59, 59, 999).getTime());
});

import { usesWord, wordForms, stemOf, meaningKeys, suggestIndex, suggestFor, likeCase, parseWordInfo, shownSynonyms, streak, addDay, dayKey, wordStatus, wordStats } from "../src/words";
import { editCardBack } from "../src/obsi";

test("word forms and stems", () => {
	assert.ok(wordForms("didactic").has("didactically"));
	assert.ok(wordForms("carry").has("carried"));
	// The way back: the saved word is the longer form.
	assert.ok(wordForms("didactically").has("didactic"));
	assert.ok(wordForms("pedagogically").has("pedagogical"));
	assert.ok(wordForms("obliquely").has("oblique"));
	assert.ok(usesWord("He spoke in a didactic manner.", "didactically"));
	assert.ok(wordForms("stop").has("stopped"));
	assert.ok(wordForms("ephemeral").has("ephemerally"));
	assert.ok(wordForms("gentle").has("gently"));
	assert.equal(stemOf("teaching"), "teach");
	assert.equal(stemOf("teaches"), "teach");
	assert.equal(stemOf("stopping"), "stop");
	assert.equal(stemOf("carries"), "carry");
	assert.deepEqual(
		wordsIn("He spoke didactically and carried it.", ["didactic", "carry"]).map((h) => h.found),
		["didactically", "carried"],
	);
});

test("suggest my words", () => {
	assert.deepEqual(meaningKeys("Intended to teach, especially in a moral way."), ["intend", "teach", "moral"]);
	const idx = suggestIndex([
		{ word: "didactic", meaning: "Intended to teach.", synonyms: ["instructive", "preachy"] },
		{ word: "ephemeral", meaning: "Lasting a very short time." },
	]);
	assert.deepEqual(suggestFor("teaching", idx), ["didactic"]);
	assert.deepEqual(suggestFor("Instructive", idx), ["didactic"]);
	assert.deepEqual(suggestFor("lasting", idx), ["ephemeral"]);
	assert.deepEqual(suggestFor("didactic", idx), []);
	assert.deepEqual(suggestFor("the", idx), []);
	assert.equal(likeCase("Teaching", "didactic"), "Didactic");
	assert.equal(likeCase("teaching", "didactic"), "didactic");
});

test("word details from the dictionaries", () => {
	const dict = [{ phonetic: "/dɪˈdæktɪk/", meanings: [{ partOfSpeech: "adjective", definitions: [{ definition: "Instructive.", example: "a didactic novel" }], synonyms: ["instructive"] }] }];
	const info = parseWordInfo(dict, [{ word: "instructive" }, { word: "preachy" }], 5);
	assert.deepEqual(info, { at: 5, v: 2, phonetic: "/dɪˈdæktɪk/", pos: "adjective", meaning: "Instructive.", example: "a didactic novel", synonyms: ["instructive", "preachy"] });
	assert.deepEqual(parseWordInfo(null, null, 1), { at: 1, v: 2, synonyms: [] });
	// Only plain English words, never the word itself.
	assert.deepEqual(parseWordInfo(null, [{ word: "vitae" }, { word: "joie de vivre" }, { word: "ça va" }, { word: "1984" }], 1, "vitae").synonyms, ["joie de vivre"]);
	// An older look-up mixed in Datamuse's "means like" words (lorem ipsum for "vitae"): not shown.
	assert.deepEqual(shownSynonyms({ at: 1, synonyms: ["lectus", "purus"] }), []);
	assert.deepEqual(shownSynonyms(info), ["instructive", "preachy"]);
	const o = { id: "obsi:didactic", kind: "word" as const, word: "didactic", meaning: "?", context: "", source: "", known: false };
	assert.equal(answerText(o, info), "*adjective · /dɪˈdæktɪk/*\n\nInstructive.\n\nExample: *a didactic novel*\n\nLike: instructive, preachy");
});

test("streak and progress", () => {
	const now = new Date(2026, 11, 7, 12).getTime();
	const day = (n: number) => dayKey(now - n * DAY);
	assert.equal(streak([day(0), day(1), day(2)], now), 3);
	assert.equal(streak([day(1), day(2)], now), 2);
	assert.equal(streak([day(2)], now), 0);
	assert.deepEqual(addDay([day(0)], now), [day(0)]);
	assert.equal(wordStatus(undefined, false), "new");
	assert.equal(wordStatus({ stability: 3, lastAt: 1 }, false), "learning");
	assert.equal(wordStatus({ stability: 30, lastAt: 1 }, false), "known");
	assert.equal(wordStatus(undefined, true), "known");
	const st = wordStats(
		[
			{ status: "new", lastAt: 0 },
			{ status: "known", lastAt: now },
		],
		[day(0)],
		now,
	);
	assert.deepEqual(st, { total: 2, fresh: 1, learning: 0, known: 1, today: 1, streak: 1 });
});

test("edit a card's back", () => {
	assert.equal(editCardBack("# Cards\r\nterse :: short\r\nx :: y", "obsi:terse", "brief"), "# Cards\r\nterse :: brief\r\nx :: y");
	assert.equal(editCardBack("a ::: b", "obsi:a", "c"), "a ::: c");
	assert.equal(editCardBack("a ::: b", "obsi:rev:b", "c"), null);
	assert.equal(editCardBack("a :: b", "obsi:zzz", "c"), null);
});

test("suggest: no noise", () => {
	assert.equal(stemOf("fugacious"), "fugacious");
	assert.equal(stemOf("ephemeralness"), "ephemeralness");
	const idx = suggestIndex([
		{ word: "ephemeral", meaning: "Lasting a short time.", synonyms: ["fleeting"] },
		{ word: "ephemerality", meaning: "The state of being ephemeral.", synonyms: ["ephemeral", "transience"] },
	]);
	assert.deepEqual(suggestFor("ephemeral", idx), []);
	assert.deepEqual(suggestFor("last", idx), []);
	assert.deepEqual(suggestFor("fleeting", idx), ["ephemeral"]);
	assert.deepEqual(suggestFor("transience", idx), ["ephemerality"]);
});

test("check my words: an example must use the word", () => {
	assert.ok(usesWord("She capitulated after a long siege.", "capitulate"));
	assert.ok(usesWord("Arithmetical errors crept in.", "arithmetical"));
	assert.ok(usesWord("A bona fide offer.", "bona fide"));
	assert.ok(!usesWord("I tried to explain my thoughts to him.", "capitulate"));
	assert.ok(!usesWord("I tried to explain my thoughts clearly.", "arithmetical"));
	const text = '{"words":[{"word":"capitulate","found":"caputulate","right":false,"why":"Means to give up.","example":"I tried to explain my thoughts to him."}]}';
	assert.equal(parseWordChecks(text, ["capitulate"])?.[0].example, "");
});

test("check my words: color the words in the note", () => {
	assert.equal(colorWords("I refuse to capitulate now.", [{ found: "capitulate", color: "right" }]), "I refuse to ==🟢capitulate== now.");
	// Checked again: the color changes, no second highlight.
	assert.equal(colorWords("I refuse to ==🟢capitulate== now.", [{ found: "capitulate", color: "wrong" }]), "I refuse to ==🔴capitulate== now.");
	// The old <mark> of 0.10.2 becomes the new syntax.
	assert.equal(colorWords('I refuse to <mark style="background: #BBFABBA6;">capitulate</mark> now.', [{ found: "capitulate", color: "almost" }]), "I refuse to ==🟡capitulate== now.");
	// Your own plain highlight is not changed.
	assert.equal(colorWords("I refuse to ==capitulate== now.", [{ found: "capitulate", color: "wrong" }]), "I refuse to ==capitulate== now.");
	// Not inside a link or a longer word.
	assert.equal(colorWords("See [[capitulate]] and capitulated.", [{ found: "capitulate", color: "right" }]), "See [[capitulate]] and capitulated.");
	assert.deepEqual(suggestFor("arithmetic", suggestIndex([{ word: "arithmetical", meaning: "Of or pertaining to arithmetic" }])), []);
});

test("check my words: almost right", () => {
	const text =
		'{"words":[{"word":"capitulate","found":"capitulate","result":"almost","why":"Capitulate takes no object.","fix":"I refuse to capitulate.","instead":"concede","example":"The city capitulated after a long siege."}]}';
	const c = parseWordChecks(text, ["capitulate"])?.[0];
	assert.equal(c?.right, false);
	assert.equal(c?.almost, true);
	assert.equal(c?.fix, "I refuse to capitulate.");
	assert.equal(c?.instead, "concede");
	assert.equal(colorWords("I refuse to capitulate.", [{ found: "capitulate", color: "almost" }]), "I refuse to ==🟡capitulate==.");
});

test("check my words: why is short, and spelling is only a real spelling", () => {
	assert.equal(shortWhy("One. Two. Three."), "One. Two.");
	assert.ok(shortWhy("word ".repeat(80)).endsWith("…"));
	assert.ok(!shortWhy("word ".repeat(80)).includes("wor…"));
	const text =
		'{"words":[{"word":"didactically","found":"didacticaly","result":"almost","spelling":"right","why":"x"},{"word":"atrium","found":"atruim","result":"right","spelling":"atrium","why":"x"}]}';
	const out = parseWordChecks(text, ["didactically", "atrium"]);
	assert.equal(out?.[0].spelling, "");
	assert.equal(out?.[1].spelling, "atrium");
});

test("a paragraph keeps its saved check after the colors go in", () => {
	const plain = "She fills the atrium of your mind.";
	assert.equal(checkKey("She fills the ==🟡atrium== of  your mind."), checkKey(plain));
	assert.equal(checkKey('She fills the <mark style="background: #FF5582A6;">atrium</mark> of your mind.'), checkKey(plain));
	assert.notEqual(checkKey("She fills the atrium of your heart."), checkKey(plain));
	assert.equal(checkKey("   "), "");
});

test("a word is found in another form of its family", () => {
	assert.deepEqual(
		wordsIn("Stay inscrutable to avoid public emaciation.", ["inscrutability", "emaciation"]).map((h) => h.found),
		["inscrutable", "emaciation"],
	);
	assert.deepEqual(
		wordsIn("He was emaciated.", ["emaciation"]).map((h) => h.found),
		["emaciated"],
	);
});

test("AI calling a word that is there missing gives no result", () => {
	const text = '{"words":[{"word":"emaciation","found":"","result":"wrong","why":"It is missing."},{"word":"indignation","found":"indignation","result":"right","why":"x"}]}';
	const out = parseWordChecks(text, ["emaciation", "indignation"], ["emaciation", "indignation"]);
	assert.deepEqual(
		out?.map((c) => c.word),
		["indignation"],
	);
	assert.equal(parseWordChecks(text, ["emaciation", "indignation"])?.length, 2);
});

test("a typo in another form of the word is found", () => {
	assert.deepEqual(
		wordsIn("Your inscrutible attitude will get us nowhere.", ["inscrutability"]).map((h) => h.found),
		["inscrutible"],
	);
	assert.deepEqual(
		wordsIn("We need to emaciate our emotions and macerate our ideologies.", ["emaciation", "macerated"]).map((h) => h.found),
		["emaciate", "macerate"],
	);
});

test("a fix must use the word, and macerate counts for macerated", () => {
	assert.ok(usesWord("Macerate the berries in sugar.", "macerated"));
	assert.ok(usesWord("She macerated the fruit.", "macerate"));
	const text = '{"words":[{"word":"macerated","found":"macerate","result":"almost","why":"x","fix":"We should soften our ideologies.","instead":"soften","example":"Macerate the berries in sugar."}]}';
	const c = parseWordChecks(text, ["macerated"])?.[0];
	assert.equal(c?.fix, "");
	assert.equal(c?.instead, "soften");
	assert.equal(c?.example, "Macerate the berries in sugar.");
});

test("an almost whose why says it fits, but then names a problem, stays almost", () => {
	const why =
		'You wrote that he macerated himself with a raiment of money. Read literally, that says he wasted himself with clothing made of money, which makes no sense. Macerate can mean to make lean or waste away, and that fits \\"himself,\\" but the thing used to do it must be a diet or fasting, not clothing.';
	const text = `{"words":[{"word":"macerated","found":"macerated","result":"almost","why":"${why}","fix":"","instead":"","example":"The monk macerated his body with fasting and prayer."}]}`;
	const c = parseWordChecks(text, ["macerated"])?.[0];
	assert.equal(c?.right, false);
	assert.equal(c?.almost, true);
	// An almost that only says it fits is still right.
	const fine = '{"words":[{"word":"macerated","found":"macerated","result":"almost","why":"It fits: macerate means to soften by soaking.","fix":"","instead":"","example":""}]}';
	assert.equal(parseWordChecks(fine, ["macerated"])?.[0].right, true);
});

test("a fix that only corrects the spelling makes the use right", () => {
	const para = "Feed the boy.\nThat man looks tired, mascerate him in a bath for a quarter hour and then we will talk.";
	const text =
		'{"words":[{"word":"macerated","found":"mascerate","result":"wrong","spelling":"macerate","why":"It needs a past tense.","fix":"That man looks tired, so macerate him in a bath for a quarter hour and then we will talk.","instead":"soak"}]}';
	// Only "so" was added: still only the spelling.
	assert.equal(parseWordChecks(text, ["macerated"], ["mascerate"], para)?.[0].right, true);
	// A real change in the words: still wrong.
	assert.equal(parseWordChecks(text.replace("in a bath", "in a hot spring"), ["macerated"], ["mascerate"], para)?.[0].right, false);
	const only = text.replace("tired, so macerate", "tired, macerate");
	const c = parseWordChecks(only, ["macerated"], ["mascerate"], para)?.[0];
	assert.equal(c?.right, true);
	assert.equal(c?.fix, "");
	assert.equal(c?.instead, "");
	assert.match(c?.why ?? "", /spelling/);
});

test("a note splits into one topic for each heading at the top level with two or more", () => {
	const h = (heading: string, level: number) => ({ heading, level });
	assert.deepEqual(splitHeadings([h("Heart", 1), h("Chambers", 2), h("Valves", 2), h("Left", 3)]), ["Chambers", "Valves"]);
	assert.deepEqual(splitHeadings([h("Parts", 1), h("Flow", 1)]), ["Parts", "Flow"]);
	assert.deepEqual(splitHeadings([h("Only one", 2)]), []);
	assert.deepEqual(splitHeadings([]), []);
	assert.deepEqual(splitHeadings([h("Same", 2), h("Same", 2)]), ["Same"]);
	// A heading with nothing under it yet is not a topic.
	const at = (heading: string, level: number, line: number) => ({ heading, level, line });
	const heads = [at("Heart", 1, 0), at("Chambers", 2, 2), at("Left", 3, 4), at("Valves", 2, 6), at("Flow", 2, 7)];
	assert.deepEqual(splitHeadings(heads, [1, 5, 8]), ["Chambers", "Flow"]);
	assert.deepEqual(splitHeadings(heads, [1]), []);
	const note = "# Heart\nIntro.\n## Chambers\nFour chambers.\n### Left\nPumps out.\n## Valves\nFour valves.";
	assert.equal(sectionUnder(note, "Chambers"), "Four chambers.\n### Left\nPumps out.");
	assert.equal(sectionUnder(note, "Valves"), "Four valves.");
});

test("Fuzzy on the phone: the newest copy of each topic wins, and 0 means taken back", () => {
	const file = (device: string, items: Record<string, { at: number; data: unknown }>) => JSON.stringify({ v: 1, device, name: "ObsiRead", at: 1, items, gone: {} });
	const phone = file("p1", { "Heart.md#Valves": { at: 100, data: { at: 90 } }, "Heart.md#Chambers": { at: 100, data: { at: 95 } }, "DNA.md": { at: 10, data: { at: 10 } } });
	// The tablet took Chambers back later (0), and tapped DNA again later.
	const tablet = file("p2", { "Heart.md#Chambers": { at: 200, data: { at: 0 } }, "DNA.md": { at: 300, data: { at: 300 } } });
	const t = fuzzyTimes([phone, tablet, "not json"]);
	assert.equal(t.get("Heart.md#Valves"), 90);
	assert.equal(t.has("Heart.md#Chambers"), false);
	assert.equal(t.get("DNA.md"), 300);
	assert.ok(FUZZY_FILE.test("Obsi/ObsiRead/Sync/fuzzy-abc.json"));
	assert.ok(!FUZZY_FILE.test("Obsi/ObsiRead/Sync/topics-abc.json"));
});

test("Fuzzy on the phone: writing about an app item with no note clears its label", () => {
	// An ObsiRead highlight picked to memorize: a topic with no note, keyed by its own id, as the label reads it.
	const id = "obsiread:hl-abc";
	const fuzzy = new Map([[id, 100], ["Heart.md", 50]]);
	const wroteAt: Record<string, number> = {};
	assert.equal(fuzzySince(fuzzy, wroteAt, id), 100);
	assert.deepEqual(stillFuzzy(fuzzy, wroteAt), [id, "Heart.md"]);
	// You write about it here (it is graded): the same key, so the label goes.
	markWritten(wroteAt, id, 200);
	assert.equal(fuzzySince(fuzzy, wroteAt, id), 0);
	assert.deepEqual(stillFuzzy(fuzzy, wroteAt), ["Heart.md"]);
	// Tapped Fuzzy again later: it is back.
	fuzzy.set(id, 300);
	assert.equal(fuzzySince(fuzzy, wroteAt, id), 300);
});

test("a topic sends the names of its pictures to the phone", () => {
	const md = "![[Heart.png|200]] text ![[Heart.png]] ![[Notes.pdf]] ![[Valve diagram.jpg#x]] ![a](img/flow.webp) ![b](<my pic.png>) ![c](https://x.com/a.svg?s=1) [[not.png]] ![[Pump.excalidraw]]";
	assert.deepEqual(imageEmbeds(md), ["Heart.png", "Valve diagram.jpg", "img/flow.webp", "my pic.png", "https://x.com/a.svg?s=1"]);
	assert.equal(imageEmbeds("![[1.png]] ![[2.png]] ![[3.png]] ![[4.png]] ![[5.png]] ![[6.png]] ![[7.png]]").length, 6);
	assert.deepEqual(imageEmbeds("No pictures."), []);
});

test("the example note uses your tag, and says how it is split", () => {
	const on = exampleNote("study", true);
	assert.ok(on.startsWith("---\ntags: [study]\n---\n"));
	assert.ok(on.includes("#study makes this note a topic"));
	assert.ok(on.includes("is its own topic"));
	assert.equal(sectionUnder(on, "Valves"), "Four valves keep blood moving one way. They close behind the blood, so it cannot flow back.");
	assert.ok(exampleNote("write", false).includes("The whole note is one topic."));
});

test("the Templater template has your tag, and empty headings when notes split", () => {
	const on = templateNote("write", true);
	assert.ok(on.startsWith("---\ntags: [write]\n---\n"));
	assert.equal((on.match(/^## <% tp\.file\.cursor\(\d\) %>$/gm) ?? []).length, 3);
	const off = templateNote("study", false);
	assert.ok(off.includes("tags: [study]"));
	assert.ok(!off.includes("##"));
});

test("a template without Templater: title and date filled in, Templater parts taken out", () => {
	const t = "---\ntags: [write]\n---\n# {{title}}\nMade {{date}} {{ time }}\n## <% tp.file.cursor(1) %>\n";
	assert.equal(fillTemplate(t, "The heart", "2026-12-08", "09:30"), "---\ntags: [write]\n---\n# The heart\nMade 2026-12-08 09:30\n## \n");
});

test("AI's quotes of wrong parts: only ones really in the answer are kept", () => {
	const ans = "The heart has four chambers.\nThe left side pumps blood to the lungs.";
	const c = parseCheck('{"grade": 2, "right": [], "missed": [], "wrong": ["left side pumps blood to the lungs", "made up words"], "unclear": ["four   CHAMBERS", "x"]}', ans);
	assert.deepEqual(c?.wrong, ["left side pumps blood to the lungs"]);
	assert.deepEqual(c?.unclear, ["four   CHAMBERS"]);
});

test("quotes get red or yellow highlights, and a word colored before goes inside", () => {
	const t = "The heart has four chambers. The left side pumps ==🟢blood== to the lungs.";
	assert.equal(
		markQuotes(t, [
			{ quote: "four chambers", color: "almost" },
			{ quote: "left side pumps blood to the lungs", color: "wrong" },
			{ quote: "not here", color: "wrong" },
		]),
		"The heart has ==🟡four chambers==. The ==🔴left side pumps blood to the lungs==.",
	);
	// A new check changes the color, and does not put a highlight in a highlight.
	assert.equal(markQuotes("A ==🔴b c== d", [{ quote: "B c", color: "almost" }]), "A ==🟡b c== d");
	assert.equal(markQuotes("A ==🟢word== here", [{ quote: "word here", color: "wrong" }]), "A ==🔴word here==");
});

test("a word used in two paragraphs is checked, and colored, in both", () => {
	const text = "It should be a cardinal sin, with a pallor frame.\n\nNever do the cardinal sins. He pallor frame fell.";
	const uses = usesIn(text, ["pallor", "cardinal"]);
	assert.deepEqual(
		uses.map((u) => [u.word, u.para, u.n]),
		[
			["cardinal", 0, 0],
			["pallor", 0, 0],
			["cardinal", 2, 1],
			["pallor", 2, 1],
		],
	);
	assert.equal(uses[3].sentence, "He pallor frame fell.");
	assert.equal(
		colorByParagraph(text, [
			{ found: "pallor", color: "almost", para: 0 },
			{ found: "pallor", color: "wrong", para: 2 },
		]),
		"It should be a cardinal sin, with a ==🟡pallor== frame.\n\nNever do the cardinal sins. He ==🔴pallor== frame fell.",
	);
	const w = worstPerWord([
		{ word: "pallor", found: "pallor", right: true, almost: false },
		{ word: "pallor", found: "pallor", right: false, almost: false },
	]);
	assert.equal(w.length, 1);
	assert.equal(w[0].right, false);
});

test("the topic a paragraph is about: only from the heading above it", () => {
	const topics = [
		{ id: "h#Chambers", title: "Heart: Chambers", part: "Chambers", text: "The heart has four chambers: two atria on top and two ventricles below." },
		{ id: "h#Valves", title: "Heart: Valves", part: "Valves", text: "Valves stop blood from going backward between chambers." },
	];
	assert.equal(topicFor("anything", "Valves", topics), "h#Valves");
	assert.equal(topicFor("anything", "Heart: Valves", topics), "h#Valves");
	// A heading with the note's name: the part the words fit best.
	assert.equal(topicFor("The atria are on top and the ventricles are below them.", "Heart", topics), "h#Chambers");
	// No heading, or one that names no topic: no topic check, even with topic words.
	assert.equal(topicFor("The atria are on top and the ventricles are below them.", "", topics), null);
	assert.equal(topicFor("Blood passes through the atrium of the heart.", "Vocab practice", topics), null);
	// A heading with the part's name in it, and your own note before the example.
	assert.equal(topicFor("anything", "Heart Chambers", topics), "h#Chambers");
	const two = [
		{ id: "ex#Chambers", title: "Heart: Chambers", part: "Chambers", text: "", example: true },
		{ id: "cs#Chambers", title: "Circulatory System: Chambers", part: "Chambers", text: "" },
		{ id: "cs#Valves", title: "Circulatory System: 2 Valves that separate atrium and ventricles", part: "2 Valves that separate atrium and ventricles", text: "" },
	];
	assert.equal(topicFor("There is also the left and right atrium.", "Heart Chambers", two), "cs#Chambers");
	// A heading named like a file: the note by its file name ("Heart"), the part by the other word.
	const named = two.map((t) => ({ ...t, file: t.id.startsWith("cs") ? "2026-12-08_school_Heart_v1" : "Heart example" }));
	assert.equal(topicFor("There are valves between the atrium and the ventricles.", "2026-12-09_school_Heart-valves_v1", named), "cs#Valves");
	assert.equal(topicFor("The heart has four chambers.", "2026-12-09_school_Heart_v1", named), "cs#Chambers");
	assert.equal(topicFor("Anything.", "2026-12-09_school_vocab_v2", named), null);
	assert.ok(headingFits("2026-12-09_school_Heart-valves_v1", named[2]));
	// A link in the heading: that topic, for sure, whatever the words say.
	assert.equal(topicFor("The heart has four chambers.", "[[2026-12-08_school_Heart_v1#2 Valves that separate atrium and ventricles|Valves]]", named), "cs#Valves");
	assert.ok(!headingFits("[[2026-12-08_school_Heart_v1#Chambers]]", named[2]));
});

test("Excalidraw drawings count as pictures in the side bar, not for the phone", () => {
	const md = "Text ![[Heart.excalidraw]] and ![[Lungs.excalidraw.md|300]] and ![[a.png]]";
	assert.deepEqual(imageEmbeds(md), ["a.png"]);
	assert.deepEqual(imageEmbeds(md, 6, true), ["Heart.excalidraw", "Lungs.excalidraw.md", "a.png"]);
});

test("a topic's name: the note's one top heading, else the file name made plain", () => {
	assert.equal(topicName("2026-12-08_school_Heart_v1", [{ heading: "Circulatory System", level: 1 }, { heading: "Chambers", level: 2 }]), "Circulatory System");
	assert.equal(topicName("2026-12-08_school_Heart_v1", [{ heading: "A", level: 2 }]), "Heart");
	assert.equal(cleanName("2026-10-24_thesis_why-parents-let-kids-game_v1"), "why parents let kids game");
	assert.equal(cleanName("The heart"), "The heart");
	assert.equal(cleanName("Photosynthesis"), "Photosynthesis");
});

test("a part with smaller parts splits again, and keeps only its own text", () => {
	const note = ["# Circulatory System", "## Functions", "Moves gases.", "## Structures of the heart", "The heart pumps blood.", "### Chambers", "Four chambers.", "### Valves", "Two valves.", "###", ""].join("\n");
	const lines = note.split("\n");
	const heads = lines.map((l, line) => ({ m: /^(#{1,6})\s*(.*)$/.exec(l), line })).filter((h) => h.m).map((h) => ({ heading: h.m![2], level: h.m![1].length, line: h.line }));
	const text = lines.map((l, i) => (l.trim() && !l.startsWith("#") ? i : -1)).filter((i) => i >= 0);
	assert.deepEqual(splitHeadings(heads, text), ["Functions", "Structures of the heart", "Chambers", "Valves"]);
	assert.equal(sectionUnder(note, "Structures of the heart"), "The heart pumps blood.");
	assert.equal(sectionUnder(note, "Chambers"), "Four chambers.");
	// One smaller heading only: it stays inside its part.
	assert.equal(sectionUnder("## A\nText.\n### B\nMore.\n## C\nx", "A"), "Text.\n### B\nMore.");
});

test("a note's name made short for a row", () => {
	assert.equal(shortName("Circulatory System"), "CS");
	assert.equal(shortName("Heart"), "Heart");
	assert.equal(shortName("why parents let kids game"), "WPLKG");
	assert.equal(shortName("World War 2"), "WW2");
});

test("a card note: its properties and the help in %% are not cards", () => {
	const note = `---\ncategories:\n  - "[[Cards]]"\ndateCreated: 2026-12-09\n---\n%%\nOne card a note.\nFront :: Back\n%%\nMitosis :: Cell division into two cells\n`;
	const cards = parseCards(note);
	assert.deepEqual(cards.map((c) => [c.word, c.meaning]), [["Mitosis", "Cell division into two cells"]]);
	assert.equal(parseCards("%% one line %%\nA :: B").length, 1);
});

test("emoji: the best ones for a name come first", () => {
	const list = parseEmojibase(JSON.stringify([
		{ unicode: "🫀", label: "anatomical heart", group: 1, tags: ["heart", "organ", "pulse"] },
		{ unicode: "❤️", label: "red heart", group: 0, tags: ["heart", "love"] },
		{ unicode: "🩸", label: "drop of blood", group: 1, tags: ["blood", "bleed"] },
		{ unicode: "🇦", label: "regional indicator A", group: 9, tags: [] },
		{ unicode: "🏻", label: "light skin tone", group: 2, tags: ["skin"] },
	]));
	assert.equal(list.length, 3);
	assert.deepEqual(suggestEmojis("The Heart", [], list).map((e) => e.e).slice(0, 2).sort(), ["❤️", "🫀"]);
	assert.equal(suggestEmojis("Circulatory System", ["blood"], list)[0].e, "🩸");
	assert.deepEqual(nameWords("2026 The Circulatory System"), ["2026", "circulatory"]);
	assert.equal(suggestEmojis("Bacteria", [], BUILT_IN)[0].e, "🦠");
	assert.deepEqual(parseEmojibase("not json"), []);
});

test("emoji: Datamuse words, and school words on the full list", () => {
	assert.deepEqual(datamuseWords([{ word: "blood flow" }, { word: "blood" }, { word: "cardiovascular system" }]), ["blood", "cardiovascular"]);
	const list = parseEmojibase(JSON.stringify([
		{ unicode: "🫀", label: "anatomical heart", group: 1, tags: ["heart"] },
		{ unicode: "🧛", label: "vampire", group: 1, tags: ["blood"] },
		{ unicode: "🧛‍♂️", label: "man vampire", group: 1, tags: ["blood"] },
	]));
	assert.equal(list.length, 2);
	assert.equal(suggestEmojis("Circulatory System", [], list)[0].e, "🫀");
});

test("emoji: the emoji in an AI answer", () => {
	assert.deepEqual(splitEmojis("🫀 🩸, 🫁 heart 🫀 ❤️"), ["🫀", "🩸", "🫁", "❤️"]);
	assert.deepEqual(splitEmojis(""), []);
});

test("explain: the word under the mouse", () => {
	const line = "critisize them with ==🟢raiment==.";
	assert.equal(wordAt(line, line.indexOf("raiment") + 3), "raiment");
	assert.equal(wordAt(line, line.indexOf("raiment") + 7), "raiment");
	assert.equal(wordAt("don't stop", 2), "don't");
	assert.equal(wordAt("a  b", 2), "");
});

test("explain: the whole dictionary entry", () => {
	const e = parseDictEntry([
		{ word: "batten", phonetics: [{}, { text: "/ˈbæt.ən/" }], meanings: [{ partOfSpeech: "verb", definitions: [{ definition: "To grow fat.", example: "He battened on others." }, { definition: "To thrive at another's cost." }], synonyms: ["fatten"] }] },
		{ word: "batten", meanings: [{ partOfSpeech: "noun", definitions: [{ definition: "A strip of wood." }] }, { partOfSpeech: "verb", definitions: [{ definition: "To fix with battens." }] }] },
	]);
	assert.equal(e?.phonetic, "/ˈbæt.ən/");
	assert.deepEqual(e?.senses.map((s) => [s.pos, s.defs.length]), [["verb", 3], ["noun", 1]]);
	assert.equal(e?.senses[0].defs[0].example, "He battened on others.");
	assert.deepEqual(e?.synonyms, ["fatten"]);
	assert.equal(parseDictEntry({ title: "No Definitions Found" }), null);
});

test("word check: right but awkward is almost", () => {
	const text = JSON.stringify({
		words: [
			{ word: "raiment", found: "raiment", result: "right", why: "Raiment means clothing. The sentence uses it correctly, though the sentence is awkward.", example: "She wore fine raiment." },
			{ word: "pallid", found: "pallid", result: "right", why: "Pallid means pale. It fits a pale figure.", example: "His pallid face." },
		],
	});
	const out = parseWordChecks(text, ["raiment", "pallid"], ["raiment", "pallid"]);
	assert.deepEqual(out?.map((c) => [c.word, c.right, c.almost]), [["raiment", false, true], ["pallid", true, false]]);
});

test("word check: another real meaning used right is right", () => {
	const text = JSON.stringify({
		words: [
			{ word: "cardinal", found: "cardinal", result: "almost", why: "Cardinal here means chief or most serious, a sense that is not the one you are learning. You are learning the sense of a counting number.", example: "Two and three are cardinal numbers." },
			{ word: "raiment", found: "raiment", result: "almost", why: "Raiment is clothing, a different sense of dress. You criticize people for their raiment, not with it: wrong preposition.", example: "She wore fine raiment." },
			{ word: "dank", found: "dank", result: "wrong", why: "You used another meaning, slang for good, which is not a real sense here.", example: "A dank cellar." },
		],
	});
	const out = parseWordChecks(text, ["cardinal", "raiment", "dank"], ["cardinal", "raiment", "dank"]);
	assert.deepEqual(out?.map((c) => [c.word, c.right, c.almost]), [["cardinal", true, false], ["raiment", false, true], ["dank", false, false]]);
});

test("word notes: written, then read back as the reference", () => {
	const n = parseWordNote(
		JSON.stringify({
			pos: "adjective, noun",
			say: "/ˈkɑːdɪnəl/",
			meanings: [
				{ pos: "adjective", def: "Of the greatest importance; chief.", example: "Lying is a cardinal sin.", from: 2 },
				{ pos: "noun", def: "A senior priest of the Catholic Church.", example: "" },
				{ pos: "noun", def: "" },
			],
			use: ["Often in fixed phrases: a cardinal sin, a cardinal rule.", "Formal in tone.", "Comes before the noun."],
			mistakes: ["Not for size: say a huge mistake, not a cardinal mistake about size."],
			like: [{ word: "chief", diff: "more general" }],
			roots: "From Latin cardo, a hinge: what everything turns on.",
			examples: ["Honesty is a cardinal value here."],
		}),
	);
	assert.ok(n);
	assert.equal(n?.meanings.length, 2);
	const text = wordNoteText("cardinal", "a counting number", n!, "2026-12-09", "deepseek-flash", "https://en.wiktionary.org/wiki/cardinal");
	assert.ok(text.startsWith("---\ntags:\n  - vocab\n  - ai-made\nword: cardinal\n"));
	assert.ok(text.includes("> [!abstract] The meaning you are learning\n> a counting number"));
	assert.ok(text.includes('1. *adjective*: Of the greatest importance; chief. [^dict]\n    - "Lying is a cardinal sin."'));
	assert.ok(text.includes("2. *noun*: A senior priest of the Catholic Church. [^ai]"));
	assert.ok(text.includes('[^dict]: From the dictionary: [Wiktionary, "cardinal"](https://en.wiktionary.org/wiki/cardinal)'));
	assert.ok(text.includes("[^ai]: Written by AI (deepseek-flash)"));
	// No dictionary page: nothing is marked as from the dictionary.
	assert.ok(!wordNoteText("cardinal", "", n!, "2026-12-09", "m").includes("[^dict]"));
	assert.deepEqual(wordNoteReference(text), [
		"adjective: Of the greatest importance; chief.",
		"noun: A senior priest of the Catholic Church.",
		"use: Often in fixed phrases: a cardinal sin, a cardinal rule.",
		"use: Formal in tone.",
		"mistake: Not for size: say a huge mistake, not a cardinal mistake about size.",
	]);
	assert.equal(parseWordNote("no json"), null);
	assert.equal(wordFileName('a/b: "c"?'), "ab c");
});

test("a cut-off word check keeps the words that are whole", () => {
	const cut = '{"words": [{"word": "dank", "found": "dank", "result": "right", "why": "Fits: a cold, \\"damp\\" mood."}, {"word": "pallor", "found": "pallor", "result": "wro';
	assert.deepEqual(wordItems(cut)?.map((x) => x.word), ["dank"]);
	assert.equal(parseWordChecks(cut, ["dank", "pallor"], ["dank", "pallor"])?.length, 1);
	assert.equal(wordItems("no json"), null);
});

test("an almost that names no mistake is right", () => {
	const text = '{"words": [{"word": "forbearance", "found": "forbearence", "result": "almost", "spelling": "forbearance", "why": "The meaning of patient restraint fits.", "fix": "something deep inside me thought of it with warm-hearted forbearance.", "instead": "", "example": "She showed great forbearance."}]}';
	const r = parseWordChecks(text, ["forbearance"], ["forbearence"]);
	assert.equal(r?.[0].right, true);
	assert.equal(r?.[0].almost, false);
	assert.match(r?.[0].why ?? "", /spelling/);
});

test("an almost that names its mistake keeps a longer why", () => {
	const why = "You battened the judge says you fastened him down with boards. That is not what you meant. Batten means to fasten with strips of wood. People batten down hatches.";
	const text = JSON.stringify({ words: [{ word: "battened", found: "battened", result: "wrong", why, fix: "", instead: "silenced", example: "They battened down the hatches." }] });
	const r = parseWordChecks(text, ["battened"], ["battened"]);
	assert.equal(r?.[0].right, false);
	assert.equal(r?.[0].why, why);
});

test("a word note made by AI has the ai-made tag", () => {
	const text = wordNoteText("pallor", "", { pos: "", say: "", meanings: [{ pos: "noun", def: "Paleness.", example: "", from: 1 }], use: [], mistakes: [], like: [], roots: "", rootsFromDict: false, examples: [] }, "2026-12-10", "m");
	assert.match(text, /^---\ntags:\n {2}- vocab\n {2}- ai-made\n/);
});

test("remove check colors: the colored words go back to plain, your own highlights stay", () => {
	const text = 'A ==🟢laconic== reply, ==🔴two words== here, my ==own== mark, and <mark style="background: #FFB8EBA6;">old</mark>.';
	const edits = colorRemovals(text);
	assert.deepEqual(edits.map((e) => e.text), ["laconic", "two words", "old"]);
	let out = text;
	for (const e of [...edits].reverse()) out = out.slice(0, e.from) + e.text + out.slice(e.to);
	assert.equal(out, "A laconic reply, two words here, my ==own== mark, and old.");
	assert.deepEqual(colorRemovals("nothing ==here=="), []);
});

const VITAE_CONTEXT =
	"ckeys in their stables and supped in an ivory manger with a jewel-frontleted horse; and, as Domitian, had wandered through a corridor lined with marble mirrors, looking round with haggard eyes for the reflection of the dagger that was to end his days, and sick with that ennui, that terrible taedium vitae, that comes on those to whom life denies nothing; and had peered through a clear emerald at th";

test("quote: cut to whole words around the word, whole sentences when they fit", () => {
	// The apps keep 400 letters, cut mid-word: the broken words go, the clause with the word stays.
	const q = trimQuote(VITAE_CONTEXT, "vitae");
	assert.ok(q.startsWith("…and, as Domitian, had wandered"), q);
	assert.ok(q.endsWith("to whom life denies nothing…"), q);
	assert.ok(q.includes("taedium vitae") && q.length <= 301);
	// A whole short quote stays as it is.
	assert.equal(trimQuote("This is the face of a satyr.", "satyr"), "This is the face of a satyr.");
	// A short quote that starts small: its first word is whole, so it stays.
	assert.equal(trimQuote("here is the duchess, looking like Artemis.", "Artemis"), "…here is the duchess, looking like Artemis.");
	// Many sentences: the one with the word and whole ones around it, while they fit.
	const many = "One sentence here. Two is short. The tonic was strong. Mr. Gray left early. " + "Filler words go on and on. ".repeat(20);
	const t = trimQuote(many, "tonic", 80);
	assert.ok(t.includes("The tonic was strong.") && t.length <= 81, t);
	assert.ok(!/^…/.test(t) && t.endsWith("…") === false, t);
	// "Mr." does not end a sentence.
	assert.equal(trimQuote("He left. Mr. Gray was late. She came.", "Gray", 20), "Mr. Gray was late.");
	// Another form of the word: still found.
	assert.ok(trimQuote(VITAE_CONTEXT, "sup", 120, (w) => w === "supped").includes("supped"));
	// A long sentence with no marks at all: whole words around the word.
	const long = "word ".repeat(60) + "target " + "word ".repeat(60);
	const w = trimQuote(long.trim(), "target", 60);
	assert.ok(w.startsWith("…") && w.endsWith("…") && w.includes("target") && !/\bwor\b|\bwo\b/.test(w), w);
	// An item: a word's quote is cut, a cloze's sentence is not.
	const o = { id: "obsi:vitae", kind: "word" as const, word: "vitae", meaning: "A curriculum vitae.", context: VITAE_CONTEXT, source: "The Picture of Dorian Gray", known: false };
	assert.equal(quoteOf(o), q);
	assert.ok(itemText(o).includes("> " + q));
	// A long title is cut at a word.
	assert.equal(itemTitle({ ...o, word: "A long quote that goes on and on, well past what a row in the side bar can show at all." }), "A long quote that goes on and on, well past what a row in the side bar can show…");
});

const VITAE_NOTE = [
	"---",
	"tags:",
	"  - ai-made",
	"word: vitae",
	"pos: noun",
	"say: /ˈviːteɪ/",
	"madeBy: some-model",
	"---",
	"",
	"> [!abstract] The meaning you are learning",
	"> A curriculum vitae.",
	"",
	"## Meanings",
	"",
	"1. *noun*: A document that lists your education, work experience, and skills, used when applying for jobs. [^ai]",
	'    - "She sent her vitae to the company along with her application."',
	"2. *noun*: The course or conduct of a life. [^ai]",
	'    - "He wrote a detailed account of his vitae in his autobiography."',
	"",
	"## Close words",
	"",
	"- **resume**: A resume is usually shorter.",
	"- **biography**: A written account of a life.",
	"- CV",
	"",
	"## Roots",
	"",
	"From Latin vita, life. [^ai]",
].join("\r\n");

test("word card: a word note gives the meaning that fits, its close words and a link", () => {
	const n = readWordNote(VITAE_NOTE);
	assert.equal(n.pos, "noun");
	assert.equal(n.say, "/ˈviːteɪ/");
	assert.equal(n.mine, "A curriculum vitae.");
	assert.deepEqual(n.meanings[1], { pos: "noun", def: "The course or conduct of a life.", example: "He wrote a detailed account of his vitae in his autobiography." });
	assert.deepEqual(n.like.map((l) => l.word), ["resume", "biography", "CV"]);
	// "taedium vitae, that comes on those to whom life denies nothing": the meaning about a life.
	assert.equal(pickMeaning(n.meanings, trimQuote(VITAE_CONTEXT, "vitae"), "vitae"), 1);
	assert.equal(pickMeaning(n.meanings, "Nothing in common here.", "vitae"), -1);
	const o = { id: "obsi:vitae", kind: "word" as const, word: "vitae", meaning: "A curriculum vitae.", context: VITAE_CONTEXT, source: "The Picture of Dorian Gray", known: false };
	const junk = { at: 1, v: 2, pos: "noun", synonyms: ["lectus", "purus"], example: "x" };
	const text = answerText(o, junk, n, "Word note: [[Words/vitae|vitae]]");
	assert.ok(text.startsWith("*noun · /ˈviːteɪ/*\n\nThe course or conduct of a life."), text);
	assert.ok(text.includes("Close words: resume, biography, CV"), text);
	assert.ok(!text.includes("lectus") && !text.includes("Like:"), text);
	assert.ok(text.includes("> …and, as Domitian") && text.endsWith("— The Picture of Dorian Gray\n\nWord note: [[Words/vitae|vitae]]"), text);
	// No meaning fits the sentence: your own meaning from the note.
	const plain = answerText({ ...o, context: "Her vitae was two pages." }, undefined, n);
	assert.ok(plain.startsWith("*noun · /ˈviːteɪ/*\n\nA curriculum vitae."), plain);
	// No note: the dictionary, as before.
	assert.ok(answerText(o, junk).includes("Like: lectus, purus"));
});

test("a meaning saved cut off goes back to its last whole sentence", () => {
	const cutOff = "An upper chamber of the heart that receives blood from the veins and forces it into a ventricle. In higher vertebrates, the right atrium receives blood from the superior vena cava and inferior vena cava, and the left atr";
	assert.equal(wholeMeaning(cutOff), "An upper chamber of the heart that receives blood from the veins and forces it into a ventricle.");
	assert.equal(wholeMeaning("A curriculum vitae."), "A curriculum vitae.");
	assert.equal(wholeMeaning("short and fine"), "short and fine");
	const one = "A very long single sentence about a thing that goes on and on without any full stop at all because the app cut it off right here in the midd";
	assert.ok(wholeMeaning(one).endsWith("right here in the…"));
});

test("broken saved settings fall back to the defaults", () => {
	const d = mergeData({ settings: { tags: "write", shows: null, ai: null, deep: 5, kinds: "x", listKind: 5, customPrompts: null, wordFolder: null, folders: "a", statusBar: "yes" }, cards: { a: null, b: "x" }, memo: "x", topicSync: 5, welcomed: "yes" });
	assert.equal(d.settings.customPrompts, DEFAULT_SETTINGS.customPrompts);
	assert.equal(d.settings.statusBar, DEFAULT_SETTINGS.statusBar);
	assert.equal(d.settings.wordFolder, "Words");
	assert.deepEqual(d.settings.folders, []);
	assert.equal(d.settings.ai.provider, DEFAULT_SETTINGS.ai.provider);
	assert.deepEqual(Object.keys(d.cards), []);
	assert.deepEqual(d.memo, {});
	assert.equal(d.welcomed, false);
	// Good data stays as it is.
	const good = mergeData({ settings: { statusBar: false, ai: { on: true, model: "m" }, customPrompts: "Why?" } });
	assert.deepEqual(mergeData(JSON.parse(JSON.stringify(good))), good);
	assert.equal(good.settings.statusBar, false);
	assert.equal(good.settings.ai.model, "m");
});

test("an apostrophe mistake alone is right, with the spelling", () => {
	const text = JSON.stringify({ words: [{ word: "courtesan", found: "courtesan's", result: "almost", spelling: "courtesans", why: "The apostrophe makes it possessive.", fix: "The courtesans would often leave him in a pitiful state.", instead: "", example: "The courtesans in the city were famous." }] });
	const [c] = parseWordChecks(text, ["courtesan"], ["courtesan's"], "The courtesan's would often leave him in a sad state.") ?? [];
	assert.equal(c.right, true);
	assert.equal(c.spelling, "courtesans");
});
