// Off by default: Settings, Reminders and keys, Record note jumps. A logger for one bug: a note that jumps to its top by itself. When the cursor goes to the top of a note
// (or the view scrolls to the top) and the text did not change, it writes what happened just before into
// .obsidian/plugins/spaced-writing/jump-log.json: the last commands, keys, focus moves and leaf changes, and
// the code path that moved the cursor. No note text is saved, only line numbers and names.
import { Transaction } from "@codemirror/state";
import { EditorView, type ViewUpdate } from "@codemirror/view";
import { Component, MarkdownView, type Plugin } from "obsidian";

type Event = { t: number; what: string };
type Entry = { at: string; kind: string; file: string; from: number; to: number; detail: string; stack: string; before: Event[] };

const KEEP_EVENTS = 40;
const KEEP_ENTRIES = 20;

export class JumpLog extends Component {
	private events: Event[] = [];
	private entries: Entry[] = [];
	private loaded = false;
	private writing: Promise<void> = Promise.resolve();
	private lastScroll = new WeakMap<Element, number>();

	private on = false;

	constructor(private plugin: Plugin) {
		super();
		// The editor part stays, but does nothing while the logger is off.
		plugin.registerEditorExtension(EditorView.updateListener.of((u) => this.on && this.onUpdate(u)));
	}

	/** Turns the logger on or off. */
	set(on: boolean) {
		if (on === this.on) return;
		this.on = on;
		if (on) this.plugin.addChild(this);
		else this.plugin.removeChild(this);
	}

	private get path(): string {
		return `${this.plugin.manifest.dir ?? `${this.plugin.app.vault.configDir}/plugins/spaced-writing`}/jump-log.json`;
	}

	/** Something happened: kept for a short time, so a jump can say what came before it. */
	note(what: string) {
		this.events.push({ t: Date.now(), what });
		if (this.events.length > KEEP_EVENTS) this.events.shift();
	}

	onload() {
		const p = this.plugin;
		const app = p.app;
		const doc = activeDocument;
		const name = (el: EventTarget | null) => {
			if (!(el instanceof HTMLElement)) return el === window ? "window" : el instanceof Document ? "page" : "other";
			const label = el.getAttribute("aria-label");
			return `${el.tagName.toLowerCase()}.${[...el.classList].slice(0, 3).join(".")}${label ? ` "${label.slice(0, 40)}"` : ""}`;
		};
		this.registerDomEvent(doc, "keydown", (e) => this.note(`key ${[e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", e.metaKey && "Meta"].filter(Boolean).join("+")}${e.ctrlKey || e.altKey || e.shiftKey || e.metaKey ? "+" : ""}${e.key.length === 1 ? "char" : e.key} on ${name(e.target)}`), { capture: true });
		this.registerDomEvent(doc, "pointerdown", (e) => this.note(`click on ${name(e.target)}`), { capture: true });
		this.registerDomEvent(doc, "focusin", (e) => this.note(`focus in ${name(e.target)}`), { capture: true });
		this.registerDomEvent(doc, "focusout", (e) => this.note(`focus out ${name(e.target)}`), { capture: true });
		this.registerDomEvent(window, "focus", () => this.note("window focus"));
		this.registerDomEvent(window, "blur", () => this.note("window blur"));
		this.registerEvent(app.workspace.on("active-leaf-change", (l) => this.note(`active leaf: ${l?.view.getViewType() ?? "none"} ${l?.view instanceof MarkdownView ? (l.view.file?.basename ?? "") : ""}`)));
		this.registerEvent(app.workspace.on("file-open", (f) => this.note(`file open: ${f?.basename ?? "none"}`)));
		this.registerEvent(app.workspace.on("layout-change", () => this.note("layout change")));
		this.registerEvent(app.vault.on("modify", (f) => this.note(`file changed on disk: ${f.name}`)));
		// Every command, by its id: the palette, hotkeys and other plugins all run them here.
		const commands = (app as unknown as { commands?: { executeCommandById?: (id: string) => boolean } }).commands;
		const orig = commands?.executeCommandById;
		if (commands && orig) {
			commands.executeCommandById = (id: string) => {
				this.note(`command ${id}`);
				return orig.call(commands, id);
			};
			this.register(() => {
				if (commands.executeCommandById !== orig) commands.executeCommandById = orig;
			});
		}
		// The palette runs commands through executeCommand, not by id.
		const box = commands as unknown as { executeCommand?: (c: { id: string }) => boolean } | undefined;
		const run = box?.executeCommand;
		if (box && run) {
			box.executeCommand = (c: { id: string }) => {
				this.note(`run ${c?.id ?? "?"}`);
				return run.call(box, c);
			};
			this.register(() => {
				if (box.executeCommand !== run) box.executeCommand = run;
			});
		}
		// A scroll to the very top of a note, from far down.
		this.registerDomEvent(
			doc,
			"scroll",
			(e) => {
				const el = e.target;
				if (!(el instanceof HTMLElement) || !el.hasClass("cm-scroller")) return;
				const was = this.lastScroll.get(el) ?? 0;
				this.lastScroll.set(el, el.scrollTop);
				if (was > 200 && el.scrollTop < 5) this.record("scroll to top", fileOf(el), was, el.scrollTop, "", "");
			},
			{ capture: true },
		);
	}

	/** The cursor went to the top of the note, with no change to the text. */
	private onUpdate(u: ViewUpdate) {
		if (!u.selectionSet || u.docChanged) return;
		const before = u.startState.selection.main.head;
		const after = u.state.selection.main.head;
		const text = u.state.doc.toString();
		const fm = /^---\r?\n[\s\S]*?\r?\n---[ \t]*(\r?\n|$)/.exec(text);
		const top = fm ? fm[0].length : 0;
		if (!(after <= top && before > top + 40)) return;
		const line = (pos: number) => u.state.doc.lineAt(pos).number;
		const why = u.transactions.map((tr) => [tr.annotation(Transaction.userEvent) ?? "", tr.scrollIntoView ? "scroll" : ""].filter(Boolean).join(" ")).join(", ");
		const stack = (new Error().stack ?? "").split("\n").slice(2, 24).map((s) => s.trim()).join("\n");
		this.record("cursor to top", fileOf(u.view.dom), line(before), line(after), `focus=${u.view.hasFocus} events=${why || "none"}`, stack);
	}

	private record(kind: string, file: string, from: number, to: number, detail: string, stack: string) {
		const now = Date.now();
		const before = this.events.filter((e) => now - e.t < 15000).map((e) => ({ t: e.t - now, what: e.what }));
		this.entries.push({ at: new Date(now).toISOString(), kind, file, from, to, detail, stack, before });
		console.warn("Spaced Writing: a note jumped to its top. Saved in jump-log.json.", kind, file, from, "→", to);
		this.save();
	}

	private save() {
		const adapter = this.plugin.app.vault.adapter;
		this.writing = this.writing.then(async () => {
			try {
				if (!this.loaded) {
					this.loaded = true;
					if (await adapter.exists(this.path)) {
						const old = JSON.parse(await adapter.read(this.path)) as { entries?: Entry[] };
						if (Array.isArray(old.entries)) this.entries = [...old.entries, ...this.entries];
					}
				}
				this.entries = this.entries.slice(-KEEP_ENTRIES);
				await adapter.write(this.path, JSON.stringify({ about: "Spaced Writing: what happened just before a note jumped to its top. Newest last.", entries: this.entries }, null, 1));
			} catch (e) {
				console.error("Spaced Writing: could not save jump-log.json", e);
			}
		});
	}
}

function fileOf(el: Element): string {
	const leaf = el.closest(".workspace-leaf");
	const title = leaf?.querySelector(".view-header-title, .inline-title")?.textContent ?? "";
	return title.trim().slice(0, 80);
}
