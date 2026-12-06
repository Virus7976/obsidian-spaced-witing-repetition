// New cards, quotes and words, in the same form the Obsi apps read them. No Obsidian parts, so it can be tested on its own.

/** Lower case, no accents, letters and digits only. */
function norm(s: string): string {
	return s
		.normalize("NFD")
		.replace(/[̀-ͯ]/g, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "");
}

/** How many letters to change, add or take away to make a into b (stops early past `max`). */
export function editDistance(a: string, b: string, max = 3): number {
	if (Math.abs(a.length - b.length) > max) return max + 1;
	let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
	for (let i = 1; i <= a.length; i++) {
		const cur = [i];
		let best = i;
		for (let j = 1; j <= b.length; j++) {
			cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
			best = Math.min(best, cur[j]);
		}
		if (best > max) return max + 1;
		prev = cur;
	}
	return prev[b.length];
}

/**
 * Saved words that loosely match what is typed: the start of the word, a part of it, or a spelling
 * close to it ("ephemral" finds "ephemeral"). Best first, at most `n`.
 */
export function looseMatch(typed: string, words: string[], n = 5): string[] {
	const q = norm(typed);
	if (!q) return [];
	const allow = q.length <= 4 ? 1 : 2;
	const scored: [number, string][] = [];
	for (const w of words) {
		const k = norm(w);
		if (!k) continue;
		let score = -1;
		if (k === q) score = 0;
		else if (k.startsWith(q)) score = 1;
		else if (k.includes(q)) score = 2;
		else {
			const d = Math.min(editDistance(q, k, allow), q.length < k.length ? editDistance(q, k.slice(0, q.length), allow) + 1 : allow + 1);
			if (d <= allow) score = 2 + d;
		}
		if (score >= 0) scored.push([score, w]);
	}
	scored.sort((a, b) => a[0] - b[0] || a[1].length - b[1].length || a[1].localeCompare(b[1]));
	const seen = new Set<string>();
	return scored.map((s) => s[1]).filter((w) => !seen.has(w.toLowerCase()) && !!seen.add(w.toLowerCase())).slice(0, n);
}

const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

/** Cards.md with one card added: "Front :: Back" on its own line. */
export function appendCard(text: string, front: string, back: string): string {
	const f = oneLine(front).split("::").join(":");
	const b = oneLine(back);
	const body = text.replace(/\s+$/, "");
	const last = body.split("\n").pop()?.trim() ?? "";
	// After a quote, a blank line, so the card is not read as part of it.
	const gap = !body ? "" : last.startsWith(">") || /^(—|– |-- |~ )/.test(last) ? "\n\n" : "\n";
	return `${body}${gap}${f} :: ${b}\n`;
}

/** Cards.md with one quote added: "> text" lines, then "— from" when it has one, with blank lines around. */
export function appendQuote(text: string, quote: string, from: string): string {
	const lines = quote
		.split(/\r?\n/)
		.map((l) => l.trim())
		.filter(Boolean)
		.map((l) => `> ${l}`);
	const src = oneLine(from).replace(/^[—–\-~ ]+/, "");
	const body = text.replace(/\s+$/, "");
	return `${body}${body ? "\n\n" : ""}${lines.join("\n")}${src ? `\n— ${src}` : ""}\n`;
}

/** A new word as the apps keep it (VocabWord in obsi-core): kind "" is a saved word. */
export function newWord(word: string, meaning: string, now: number): Record<string, unknown> {
	return { word: oneLine(word), status: "learning", context: "", source: "", sourceId: "", meaning: oneLine(meaning), addedAt: now, app: "Spaced Writing", at: now, gone: false, knewIt: 0, card: null, kind: "" };
}

/** The first meaning from a Datamuse "md=d" answer: "n\tshort-lived" becomes "short-lived". */
export function firstMeaning(json: unknown): string {
	const list = Array.isArray(json) ? (json as { defs?: unknown }[]) : [];
	for (const w of list) {
		const defs = Array.isArray(w?.defs) ? w.defs : [];
		const d = defs.find((x): x is string => typeof x === "string" && !!x.trim());
		// "n\t(uncountable) The state of…": no part of speech, no labels in brackets at the start.
		if (d) return oneLine(d.includes("\t") ? d.slice(d.indexOf("\t") + 1) : d).replace(/^(\([^)]*\)\s*)+/, "");
	}
	return "";
}
