// After a window closes, the keyboard must land somewhere you can work. Obsidian puts it back on what had
// it before the window opened. When that is gone (one window opened from another, or a list drawn again),
// the keyboard would be on the page itself, where no key does anything.
import type { App } from "obsidian";

/** The keyboard is nowhere: on the page, or on something no longer in it. */
export function focusLost(doc: Document = activeDocument): boolean {
	const a = doc.activeElement;
	return !a || a === doc.body || !a.isConnected;
}

/**
 * A moment after a window closes: when the keyboard is nowhere, it goes to the note you were in
 * (the newest tab in the middle), with its cursor where it was.
 */
export function focusBack(app: App, delay = 30): void {
	window.setTimeout(() => {
		// Another window opened meanwhile (Add a word from My words) has the keyboard: then it is not lost.
		if (!focusLost()) return;
		const leaf = app.workspace.getMostRecentLeaf();
		if (leaf) app.workspace.setActiveLeaf(leaf, { focus: true });
	}, delay);
}
