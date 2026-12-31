// Suggested keys, the way Excalidraw Hotkeys does it: no default hotkeys (the store asks for none),
// but one button that gives each command its suggested key. A key another command uses is skipped.
import { ButtonComponent, Modal, Notice, Platform, type App, type Hotkey, type Modifier } from "obsidian";
import type SpacedWritingPlugin from "./main";
import { focusBack, focusLost } from "./focusBack";
import { plural } from "./text";

/** Internal parts of App that Obsidian does not type. */
interface HotkeyManager {
	customKeys?: Record<string, Hotkey[]>;
	defaultKeys?: Record<string, Hotkey[]>;
	setHotkeys?(id: string, keys: Hotkey[]): void;
	save?(): Promise<void> | void;
	bake?(): void;
}
type AppInternals = App & { hotkeyManager?: HotkeyManager };

export const SUGGESTED: { id: string; keys: Hotkey[]; what: string }[] = [
	{ id: "start-session", keys: [{ modifiers: ["Alt"], key: "W" }], what: "Start writing" },
	{ id: "heading-for-next", keys: [{ modifiers: ["Alt"], key: "H" }], what: "Add a heading for the next one" },
	{ id: "check-answer", keys: [{ modifiers: ["Alt"], key: "C" }], what: "Check what I wrote" },
	{ id: "add-word", keys: [{ modifiers: ["Alt"], key: "D" }], what: "Add a word" },
	{ id: "check-words", keys: [{ modifiers: ["Alt"], key: "K" }], what: "Check my words with AI" },
];

function manager(app: App): HotkeyManager | undefined {
	return (app as AppInternals).hotkeyManager;
}

/** The keys set for one of this plugin's commands in Settings, Hotkeys. */
export function keysFor(app: App, pluginId: string, id: string): Hotkey[] {
	const hm = manager(app);
	const full = `${pluginId}:${id}`;
	return hm?.customKeys?.[full] ?? hm?.defaultKeys?.[full] ?? [];
}

/** "Alt+W", or "⌥W" on a Mac. */
export function keyText(h: Hotkey): string {
	const mac: Record<string, string> = { Mod: "⌘", Meta: "⌘", Ctrl: "⌃", Alt: "⌥", Shift: "⇧" };
	const pc: Record<string, string> = { Mod: "Ctrl", Meta: "Win", Ctrl: "Ctrl", Alt: "Alt", Shift: "Shift" };
	const key = h.key === "Enter" ? (Platform.isMacOS ? "↵" : "Enter") : h.key.length === 1 ? h.key.toUpperCase() : h.key;
	return Platform.isMacOS ? h.modifiers.map((m) => mac[m] ?? m).join("") + key : [...h.modifiers.map((m) => pc[m] ?? m), key].join("+");
}

/** Gives each command without a key its suggested key. Returns how many were set. */
export async function applySuggested(plugin: SpacedWritingPlugin, replace = false): Promise<number> {
	const hm = manager(plugin.app);
	if (!hm?.setHotkeys) return 0;
	const mine = `${plugin.manifest.id}:`;
	const sig = (h: Hotkey) => [...h.modifiers].map((m: Modifier) => (m === "Mod" ? (Platform.isMacOS ? "Meta" : "Ctrl") : m)).sort().join("+") + "+" + h.key.toUpperCase();
	const taken = new Set<string>();
	for (const map of [hm.customKeys, hm.defaultKeys]) {
		for (const [id, keys] of Object.entries(map ?? {})) {
			if ((replace && id.startsWith(mine)) || !Array.isArray(keys)) continue;
			if (map === hm.defaultKeys && hm.customKeys && id in hm.customKeys) continue;
			for (const h of keys) taken.add(sig(h));
		}
	}
	let n = 0;
	for (const a of SUGGESTED) {
		const full = mine + a.id;
		if (!replace && (hm.customKeys?.[full] ?? []).length > 0) continue;
		const keys = a.keys.filter((h) => !taken.has(sig(h)));
		if (!keys.length) continue;
		hm.setHotkeys(full, keys);
		for (const h of keys) taken.add(sig(h));
		n++;
	}
	await hm.save?.();
	hm.bake?.();
	return n;
}

/** On first start: how it works in three lines, and the suggested keys. */
export class WelcomeModal extends Modal {
	constructor(private plugin: SpacedWritingPlugin) {
		super(plugin.app);
	}

	onOpen() {
		this.setTitle("Spaced Writing");
		const { contentEl } = this;
		const steps = contentEl.createEl("ol", { cls: "sw-welcome" });
		steps.createEl("li", { text: `Add #${this.plugin.tagName()} to a note. It is now a topic.` });
		steps.createEl("li", { text: "The side bar lists a few things to write about. Write about them in your own note, with your own headings." });
		steps.createEl("li", { text: "Click one in the side bar. It shows what the note really says. Say if you had it right." });
		if (!Platform.isMobile) {
			contentEl.createEl("p", { text: "Use the suggested keys?" });
			const list = contentEl.createEl("ul", { cls: "sw-welcome-keys" });
			for (const a of SUGGESTED) {
				const li = list.createEl("li");
				li.createEl("kbd", { text: a.keys.map(keyText).join(", ") });
				li.appendText(" " + a.what);
			}
		}
		const bar = contentEl.createDiv({ cls: "modal-button-container" });
		if (!Platform.isMobile) {
			const use = new ButtonComponent(bar)
				.setButtonText("Use suggested keys")
				.setCta()
				.onClick(() => {
					void applySuggested(this.plugin).then((n) => new Notice(n ? `Set ${plural(n, "key")}.` : "Those keys are already in use. Pick your own in Settings, Hotkeys."));
					this.close();
				});
			// Enter takes the suggested keys.
			window.setTimeout(() => use.buttonEl.focus(), 0);
		}
		new ButtonComponent(bar).setButtonText(Platform.isMobile ? "Got it" : "Not now").onClick(() => this.close());
	}

	onClose() {
		this.plugin.data.welcomed = true;
		this.plugin.saveSoon();
		this.contentEl.empty();
		// The side bar opens, so the next step is in sight. The keyboard goes to your note.
		void this.plugin.openView().then((view) => {
			// No note open yet (a new vault): the keyboard goes to the list instead.
			if (this.app.workspace.getMostRecentLeaf()?.view.getViewType() === "markdown") focusBack(this.app);
			else window.setTimeout(() => focusLost() && view.focusList(), 30);
		});
	}
}
