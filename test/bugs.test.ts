// Bugs found in the logic, each with the test that showed it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { goodTexts, newlySeen, parseSync } from "../src/obsi";
import { mergeSyncTexts } from "../src/share";
import { oneAtATime } from "../src/serial";

const file = (items: Record<string, unknown>, gone: Record<string, number> = {}) => JSON.stringify({ v: 1, items, gone });

test("sync: a removal at the same time as a change wins, whichever file is read first", () => {
	const kept = file({ ephemeral: { at: 100, data: { word: "ephemeral", at: 100 } } });
	const removed = file({}, { ephemeral: 100 });
	assert.equal(parseSync([removed, kept]).length, 0);
	assert.equal(parseSync([kept, removed]).length, 0);
	// The same rule as the topics and review files.
	assert.equal(mergeSyncTexts([removed, kept]).size, 0);
	// A newer change still brings it back.
	const back = file({ ephemeral: { at: 101, data: { word: "ephemeral", at: 101 } } });
	assert.equal(parseSync([removed, back]).length, 1);
	assert.equal(parseSync([back, removed]).length, 1);
});

test("sync: a file half written by a phone sync keeps its words from the last good copy", () => {
	const kept = new Map<string, string>();
	const good = file({ lucid: { at: 1, data: { word: "lucid", at: 1 } } });
	const other = file({ vivid: { at: 1, data: { word: "vivid", at: 1 } } });
	assert.equal(parseSync(goodTexts(kept, [{ path: "a.json", text: good }, { path: "b.json", text: other }])).length, 2);
	// a.json is being written: cut off in the middle, or empty for a moment.
	for (const half of [good.slice(0, 20), ""]) {
		const words = parseSync(goodTexts(kept, [{ path: "a.json", text: half }, { path: "b.json", text: other }]));
		assert.deepEqual(words.map((w) => w.word).sort(), ["lucid", "vivid"]);
	}
	// A file that is gone is gone.
	assert.deepEqual(parseSync(goodTexts(kept, [{ path: "b.json", text: other }])).map((w) => w.word), ["vivid"]);
	assert.ok(!kept.has("a.json"));
	// A file never read well is left out, as before.
	assert.equal(goodTexts(new Map(), [{ path: "c.json", text: "{" }]).length, 0);
});

test("word notes: a word that was missing for a moment is not new when it comes back", () => {
	let r = newlySeen(null, ["obsi:a", "obsi:b"]);
	assert.deepEqual(r.added, []);
	r = newlySeen(r.seen, ["obsi:a"]);
	assert.deepEqual(r.added, []);
	r = newlySeen(r.seen, ["obsi:a", "obsi:b", "obsi:c"]);
	assert.deepEqual(r.added, ["obsi:c"]);
});

test("loading: a load asked for while one runs does not run beside it, and waits for a fresh run", async () => {
	let running = 0;
	let most = 0;
	let runs = 0;
	let gate: () => void = () => {};
	const load = oneAtATime(async () => {
		running++;
		most = Math.max(most, running);
		runs++;
		if (runs === 1) await new Promise<void>((r) => (gate = r));
		running--;
	});
	const a = load();
	const b = load();
	const c = load();
	gate();
	await Promise.all([a, b, c]);
	assert.equal(most, 1);
	// The first run, and one more for the calls made while it ran: those callers see what was read after.
	assert.equal(runs, 2);
	await load();
	assert.equal(runs, 3);
});

test("loading: a failed run lets the next call run again", async () => {
	let n = 0;
	const load = oneAtATime(async () => {
		n++;
		if (n === 1) throw new Error("read failed");
	});
	await assert.rejects(load());
	await load();
	assert.equal(n, 2);
});
