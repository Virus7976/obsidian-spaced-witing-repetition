// The keys at the bottom of every picker, in the words of Obsidian's own quick switcher.
// No Obsidian parts, so it can be tested on its own.

export interface PickerKey {
	command: string;
	purpose: string;
}

/**
 * "↑↓ to navigate", "↵ to <verb>", any keys of its own, "ctrl ↵ to open in a new tab" when `newTab` names the
 * modifier ("ctrl" or "cmd"), and "esc to dismiss".
 */
export function pickerKeys(verb: string, own: PickerKey[] = [], newTab = ""): PickerKey[] {
	// On a phone there is no keyboard to tell about. (Obsidian marks the page is-mobile; tests have no page.)
	if (typeof activeDocument !== "undefined" && activeDocument.body?.classList.contains("is-mobile")) return [];
	return [
		{ command: "↑↓", purpose: "to navigate" },
		{ command: "↵", purpose: `to ${verb}` },
		...own,
		...(newTab ? [{ command: `${newTab} ↵`, purpose: "to open in a new tab" }] : []),
		{ command: "esc", purpose: "to dismiss" },
	];
}
