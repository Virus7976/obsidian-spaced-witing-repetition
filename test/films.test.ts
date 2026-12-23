import { test } from "node:test";
import assert from "node:assert/strict";
import { askKey, filmAsks, filmNoteLines, filmOrder, filmQuotes, oneEach, pickAsk, pickFilm, quoteBlock, readFilm, type Film } from "../src/films";
import { isQuote, ownWords, usesIn } from "../src/wordCheck";

const DAY = 24 * 60 * 60 * 1000;
const fm = { type: "film", status: "watched", title: "Arrival", year: 2016, tmdb_id: 329865, rating: 4.5, characters: ["Louise Banks", "Ian Donnelly"], poster: "Movies/_posters/329865.jpg" };

test("readFilm: only films and series you watched", () => {
	assert.equal(readFilm(fm, "a.md")?.id, "film:329865");
	assert.equal(readFilm({ ...fm, type: "tv", status: "completed" }, "a.md")?.id, "tv:329865");
	assert.equal(readFilm({ ...fm, status: "watchlist" }, "a.md"), null);
	assert.equal(readFilm({ ...fm, status: "abandoned" }, "a.md"), null);
	assert.equal(readFilm({ ...fm, type: "obsitube-movie" }, "a.md"), null);
	assert.equal(readFilm(undefined, "a.md"), null);
	assert.equal(readFilm({ type: "film", status: "watched", title: 1917 }, "b.md")?.title, "1917");
	assert.equal(readFilm({ ...fm, poster: "https://x.org/a.jpg" }, "a.md")?.poster, undefined);
});

test("readFilm: a film only ObsiTube has yet, and each film once", () => {
	const tube = readFilm({ type: "obsitube-movie", title: "Breach", year: 2007, tmdb_id: 4169, watched: "2026-12-22", rating: 2.5 }, "Obsi/Breach.md")!;
	assert.equal(tube.id, "film:4169");
	assert.equal(tube.seen, "2026-12-22");
	assert.equal(readFilm({ type: "obsitube-movie", title: "Later", tmdb_id: 1 }, "x.md"), null);
	const reel = readFilm({ ...fm, title: "Breach", tmdb_id: 4169 }, "Movies/Breach.md")!;
	assert.deepEqual(oneEach([{ film: tube, tube: true }, { film: reel, tube: false }]).map((f) => f.path), ["Movies/Breach.md"]);
	assert.deepEqual(oneEach([{ film: tube, tube: true }]).map((f) => f.path), ["Obsi/Breach.md"]);
	assert.deepEqual(filmNoteLines("## Review\n\nIt was weak storytelling to me.\n\n^hl-9f1176a93abe42f9aaaaaaaaaaaa\n").own.map((l) => l.text), ["It was weak storytelling to me."]);
});

test("readFilm: the lead is a real name only", () => {
	const lead = (c: string) => readFilm({ ...fm, characters: [c] }, "a.md")?.lead;
	assert.equal(lead("Louise Banks"), "Louise Banks");
	assert.equal(lead("Gru (voice)"), "Gru");
	assert.equal(lead("Bruce Wayne / Batman"), "Bruce Wayne");
	assert.equal(lead("8-Year-Old Hannah"), undefined);
	assert.equal(lead("Self"), undefined);
});

test("filmQuotes: your lines, not AI's callouts", () => {
	const note = "---\ntype: obsitube-movie\n---\n\n> [!abstract] How these fit\n> Some AI text.\n\n> ==🟡It's like Mr. Potato Head.==\n> [2:53](obsitube://movie/x?t=173) #bias\n\n> [!context] More AI\n> Text.\n\n> 🟡 All those moments will be lost,\n> like tears in rain.\n> — 1:52:10\n";
	assert.deepEqual(filmQuotes(note), ["It's like Mr. Potato Head.", "All those moments will be lost, like tears in rain."]);
	assert.deepEqual(filmQuotes(note.replace(/\n/g, "\r\n")).length, 2);
	assert.deepEqual(filmQuotes("no quotes"), []);
	assert.deepEqual(filmQuotes("> ==🟡Dave... ...this is over.=="), ["Dave… this is over."]);
	assert.deepEqual(filmQuotes(`> ==🟡${"long ".repeat(40)}==`), []);
});

test("filmAsks: only from what the note has", () => {
	const f = readFilm({ ...fm, director: ["[[Movies/People/Denis Villeneuve|Denis Villeneuve]]"], genres: ["Science Fiction", "constructor"], watch_count: 2 }, "a.md")!;
	const all = filmAsks(f).map((a) => a.ask);
	assert.ok(all.some((a) => a.includes("4.5 stars")));
	assert.ok(all.some((a) => a.startsWith("Denis Villeneuve made Arrival.")));
	assert.ok(all.some((a) => a.includes("Louise Banks and Ian Donnelly")));
	assert.ok(all.some((a) => a.includes("2 times")));
	assert.ok(all.some((a) => a.includes("about our own time")));
	assert.ok(!filmAsks({ id: "x", path: "x", title: "X" }).some((a) => /star|undefined|made X/.test(a.ask)));
});

test("filmNoteLines: dialogue you wrote down is a quote, the rest is yours", () => {
	const note = `---\ntype: film\n---\n\n## Notes\n\n## 15 Nov 2026 Â· ★★★★\n\nHe says, "Everyone has to deal with past projections of themselves." This is true.\n\nSkip the small talk and go for what you want.\n\nNice.\n\nNash: Classes will dull your mind.\nAlicia: How do you know for sure?\nNash: I just believe it.\nAlicia: But it is not proven yet.\nReminder: buy the soundtrack for the car\n\n> [!info] AI text that is long enough to count here\n\n## Season 1\n\nNot a review, so this part is not read at all.\n`;
	const { quotes, own } = filmNoteLines(note, ["John Nash", "Alicia Nash"]);
	assert.deepEqual(quotes, [{ text: "Everyone has to deal with past projections of themselves." }, { text: "Classes will dull your mind.", from: "Nash" }, { text: "Alicia: How do you know for sure? Nash: I just believe it." }]);
	assert.deepEqual(own, [
		{ text: "Skip the small talk and go for what you want.", from: "15 Nov 2026" },
		{ text: "Reminder: buy the soundtrack for the car", from: "15 Nov 2026" },
	]);
	const long = filmNoteLines(`## Notes\n\n${"word ".repeat(60)}`).own[0].text;
	assert.ok(long.length <= 141 && long.endsWith("word…"));
	assert.deepEqual(filmNoteLines(""), { quotes: [], own: [] });
});

test("pickAsk: what a quote means to you, and no question twice until all were asked", () => {
	const f = readFilm(fm, "a.md")!;
	const lines = { quotes: [{ text: "A line here.", from: "Ian" }], own: [{ text: "I liked the calm start of it." }] };
	assert.deepEqual(pickAsk(f, lines, [], () => 0), { ask: "What does this quote mean to you?", quote: "A line here.", from: "Ian" });
	const asked: string[] = [];
	const total = 5 + 3 + filmAsks(f).length;
	for (let i = 0; i < total; i++) asked.push(askKey(pickAsk(f, lines, asked)));
	assert.equal(new Set(asked).size, total);
	assert.notEqual(askKey(pickAsk(f, lines, asked)), asked[asked.length - 1]);
	assert.equal(pickAsk(f, { quotes: [], own: [] }).quote, undefined);
});

test("quoteBlock: the words of a quote in your note are not checked as yours", () => {
	const q = quoteBlock({ quote: "It is a didactic “tale”.", from: "Ian" });
	assert.equal(q, "> “It is a didactic \"tale\".” (Ian)\n");
	assert.ok(isQuote(q));
	assert.ok(isQuote("> [!quote] [[Breach (2007)|Breach]] · [53:41](obsitube://movie/x?t=3221)\n> Go to work, do your job."));
	assert.ok(isQuote("> A line.\n>\n> — [[Breach (2007)|Breach]]"));
	assert.ok(!isQuote("> [!note] My answer\n> I think that."));
	assert.ok(!isQuote("> A line.\nMy own words."));
	assert.ok(!isQuote("My words."));
	const text = `${q}\nTo me, a didactic film teaches.`;
	assert.equal(ownWords(text).trim(), "To me, a didactic film teaches.");
	const uses = usesIn(text, ["didactic"]);
	assert.equal(uses.length, 1);
	assert.equal(uses[0].para, 2);
	assert.equal(quoteBlock({}), "");
});

test("filmOrder: watched last first, then the ones not marked", () => {
	const film = (id: string, o: Partial<Film> = {}): Film => ({ id, path: id, title: id, ...o });
	const list = [film("b"), film("z", { unmarked: true, seen: "2026-12-30" }), film("a"), film("old", { seen: "2026-01-01" }), film("new", { seen: "2026-12-19" })];
	assert.deepEqual(filmOrder(list).map((f) => f.id), ["new", "old", "a", "b", "z"]);
	assert.equal(readFilm({ ...fm, status: "watchlist" }, "a.md", true)?.unmarked, true);
});

test("pickFilm: never written first, a passed one waits, else the oldest", () => {
	const film = (id: string): Film => ({ id, path: id, title: id });
	const [a, b, c] = ["a", "b", "c"].map(film);
	const now = 100 * DAY;
	assert.equal(pickFilm([a, b, c], { a: { wrote: 1 }, b: { passed: now - DAY } }, "", now)?.id, "c");
	assert.equal(pickFilm([a, b], { b: { passed: now - 15 * DAY } }, "a", now)?.id, "b");
	assert.equal(pickFilm([a, b, c], { a: { wrote: 9 }, b: { wrote: 5 }, c: { wrote: 7 } }, "", now)?.id, "b");
	assert.equal(pickFilm([a], {}, "a", now)?.id, "a");
	assert.equal(pickFilm([], {}, "", now), null);
	assert.equal(pickFilm([a, { ...b, seen: new Date(now - 2 * DAY).toISOString().slice(0, 10) }, c], {}, "", now, () => 0)?.id, "b");
});
