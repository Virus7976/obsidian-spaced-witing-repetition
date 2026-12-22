import { test } from "node:test";
import assert from "node:assert/strict";
import { filmAsks, filmQuotes, pickAsk, pickFilm, readFilm, type Film } from "../src/films";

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

test("filmAsks: a quote only when you saved one, stars only when you gave them", () => {
	const f = readFilm(fm, "a.md")!;
	assert.ok(!filmAsks(f, []).some((a) => a.includes("“")));
	assert.ok(filmAsks(f, ["A line here."]).some((a) => a.startsWith("“A line here.”")));
	assert.ok(filmAsks(f, []).some((a) => a.includes("4.5 stars")));
	assert.ok(!filmAsks({ ...f, rating: undefined, lead: undefined }, []).some((a) => /star|undefined/.test(a)));
	const first = pickAsk(f, [], "", () => 0);
	assert.notEqual(pickAsk(f, [], first, () => 0), first);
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
});
