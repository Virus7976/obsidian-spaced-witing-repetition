// The questions. Each review asks about a topic in a different way, so you learn the idea, not one card.
// No Obsidian parts, so it can be tested on its own.

export interface PromptKind {
	id: string;
	/** The name in Settings. */
	name: string;
	/** What it asks. {topic} is the topic, {other} another topic. */
	text: string;
}

export const KINDS: PromptKind[] = [
	{ id: "explain", name: "Explain it", text: "Explain {topic} in your own words." },
	{ id: "example", name: "Real example", text: "Give a real example of {topic}, from your own life or work if you can." },
	{ id: "use", name: "Use it", text: "Describe a real moment when you would use {topic}. What would you do?" },
	{ id: "child", name: "Explain to a child", text: "Explain {topic} to a 10-year-old." },
	{ id: "connect", name: "Connect two topics", text: "How does {topic} connect to {other}?" },
	{ id: "why", name: "Why it matters", text: "Why does {topic} matter? What problem does it solve?" },
	{ id: "mistake", name: "Common mistake", text: "What do people often get wrong about {topic}?" },
	{ id: "not", name: "What it is not", text: "What is {topic} easy to mix up with? How are they different?" },
];

/** For a word from the Obsi apps' vocabulary. */
export const WORD_KINDS: PromptKind[] = [
	{ id: "w-day", name: "", text: "Write a sentence about your own day that uses “{topic}”." },
	{ id: "w-define", name: "", text: "Say what “{topic}” means without using the word." },
	{ id: "w-moment", name: "", text: "Describe a real moment when you would say “{topic}”." },
	{ id: "w-near", name: "", text: "Name a word close in meaning to “{topic}”. How are they different?" },
	{ id: "w-story", name: "", text: "Write two sentences of a story that use “{topic}”." },
];

/** For a quote from the Obsi apps. */
export const QUOTE_KINDS: PromptKind[] = [
	{ id: "q-own", name: "", text: "Put this in your own words: “{topic}”" },
	{ id: "q-life", name: "", text: "Where does this apply in your own life? “{topic}”" },
	{ id: "q-agree", name: "", text: "Do you agree? Why or why not? “{topic}”" },
];

export interface Prompt {
	/** The kind id, or "custom:<n>" for a prompt of your own. */
	kind: string;
	text: string;
	/** The other topic, for a connect prompt. */
	other?: string;
}

/** Your own prompts, one a line. A line with no {topic} gets "Topic: …" put before it. */
export function customKinds(lines: string): PromptKind[] {
	return lines
		.split(/\r?\n/)
		.map((l) => l.trim())
		.filter(Boolean)
		.map((text, i) => ({ id: "custom:" + i, name: text, text: text.includes("{topic}") ? text : "{topic}: " + text }));
}

/**
 * A prompt for a topic. It never repeats the kinds in `recent` while others are left.
 * A kind that needs {other} is skipped when there is no other topic.
 */
export function pickPrompt(topic: string, kinds: PromptKind[], recent: string[], others: string[], rand: () => number = Math.random): Prompt {
	const usable = kinds.filter((k) => !k.text.includes("{other}") || others.length > 0);
	const list = usable.length ? usable : [KINDS[0]];
	// Avoid the last few kinds, but never so many that nothing is left.
	const avoid = new Set(recent.slice(0, Math.min(recent.length, list.length - 1)));
	const fresh = list.filter((k) => !avoid.has(k.id));
	const kind = fresh[Math.floor(rand() * fresh.length)] ?? list[0];
	const other = kind.text.includes("{other}") ? others[Math.floor(rand() * others.length)] : undefined;
	return { kind: kind.id, text: fill(kind.text, topic, other), other };
}

function fill(text: string, topic: string, other?: string): string {
	return text.split("{topic}").join(topic).split("{other}").join(other ?? "");
}

/** The kinds list after one more use: newest first, at most 4. */
export function remember(recent: string[], kind: string): string[] {
	return [kind, ...recent.filter((k) => k !== kind)].slice(0, 4);
}
