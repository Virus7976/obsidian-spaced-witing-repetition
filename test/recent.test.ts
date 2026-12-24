import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanRecent, parentOf, recentFirst, recentRank, rememberFolder, RECENT_MAX } from "../src/recent";
import { mergeData } from "../src/settings";

test("parentOf: the folder a path is in, root is empty", () => {
	assert.equal(parentOf("School/Heart.md"), "School");
	assert.equal(parentOf("A/B/C.md"), "A/B");
	assert.equal(parentOf("Top.md"), "");
});

test("rememberFolder moves the folder to the front, no repeats, capped, never the root", () => {
	assert.deepEqual(rememberFolder(["A", "B"], "B"), ["B", "A"]);
	assert.deepEqual(rememberFolder(["A", "B"], "C"), ["C", "A", "B"]);
	assert.deepEqual(rememberFolder(["A"], ""), ["A"]);
	const full = ["1", "2", "3", "4", "5"];
	const next = rememberFolder(full, "6");
	assert.equal(next.length, RECENT_MAX);
	assert.equal(next[0], "6");
	assert.ok(!next.includes("5"));
});

test("recentRank: a folder by itself, a note by its own folder only", () => {
	const recent = ["School", "Books/Dune"];
	assert.equal(recentRank("School", true, recent), 0);
	assert.equal(recentRank("Books/Dune/Paul.md", false, recent), 1);
	// A note deeper down is not in the recent folder itself.
	assert.equal(recentRank("School/Bio/Heart.md", false, recent), Infinity);
	assert.equal(recentRank("Books", true, recent), Infinity);
});

test("recentFirst keeps each group's order and puts the newest recent first", () => {
	const items = ["x1", "b1", "x2", "a1", "b2"];
	const rank = (s: string) => (s[0] === "a" ? 0 : s[0] === "b" ? 1 : Infinity);
	assert.deepEqual(recentFirst(items, rank), ["a1", "b1", "b2", "x1", "x2"]);
	// Nothing recent: the order is untouched.
	assert.deepEqual(recentFirst(items, () => Infinity), items);
});

test("cleanRecent drops junk and repeats", () => {
	assert.deepEqual(cleanRecent(["A", 3, "", " ", "A", "B"]), ["A", "B"]);
	assert.deepEqual(cleanRecent("A"), []);
	assert.deepEqual(cleanRecent(undefined), []);
});

test("addRecent survives a load and is cleaned", () => {
	const loaded = mergeData({ settings: { addRecent: ["School", 1, "School", "Books"] } });
	assert.deepEqual(loaded.settings.addRecent, ["School", "Books"]);
	assert.deepEqual(mergeData({}).settings.addRecent, []);
});

test("renameRecent follows a renamed folder and the folders inside it", async () => {
	const { renameRecent } = await import("../src/recent");
	assert.deepEqual(renameRecent(["School", "School/Bio", "Schoolwork"], "School", "Uni"), ["Uni", "Uni/Bio", "Schoolwork"]);
	// Renamed onto a folder already in the list: no repeat.
	assert.deepEqual(renameRecent(["A", "B"], "A", "B"), ["B"]);
	assert.deepEqual(renameRecent(["A"], "C", "D"), ["A"]);
});
