// A setting row that shows its values as pills, like tags in Properties, with suggestions as you type.
// Built on Obsidian's own multi-select classes, so it looks like the rest of the app in every theme.
import { AbstractInputSuggest, setIcon, type App, type Setting } from "obsidian";

export interface PillOptions {
	/** The values now. Read again after each change. */
	values: () => string[];
	/** How a value shows on its pill, like "#write" for "write". */
	label?: (v: string) => string;
	/** An icon on each pill, like "folder". */
	icon?: string;
	placeholder: string;
	/** What to suggest for what is typed. The values already in are left out by the row. */
	suggest: (query: string) => string[];
	/** Turns what was typed into a value, or null when it cannot be one (then nothing is added). */
	clean: (typed: string) => string | null;
	add: (v: string) => void | Promise<void>;
	remove: (v: string) => void | Promise<void>;
}

class PillSuggest extends AbstractInputSuggest<string> {
	constructor(
		app: App,
		input: HTMLInputElement,
		private opts: PillOptions,
	) {
		super(app, input);
		this.limit = 30;
	}

	protected getSuggestions(query: string): string[] {
		const have = new Set(this.opts.values());
		return this.opts.suggest(query.trim()).filter((v) => !have.has(v));
	}

	renderSuggestion(value: string, el: HTMLElement) {
		el.setText(this.opts.label ? this.opts.label(value) : value);
	}
}

/** Fills a Setting's control area with pills and a box to type a new one in. */
export function pillRow(app: App, setting: Setting, opts: PillOptions) {
	setting.settingEl.addClass("sw-pill-setting");
	const box = setting.controlEl.createDiv({ cls: "multi-select-container sw-pills", attr: { "data-sw-pills": opts.placeholder } });
	const input = createEl("input", { cls: "multi-select-input", attr: { type: "text", placeholder: opts.placeholder, "aria-label": opts.placeholder } });

	const draw = () => {
		box.querySelectorAll(".multi-select-pill").forEach((p) => p.remove());
		for (const v of opts.values()) {
			const pill = createDiv({ cls: "multi-select-pill" });
			const content = pill.createDiv({ cls: "multi-select-pill-content" });
			if (opts.icon) setIcon(content.createSpan({ cls: "sw-pill-icon" }), opts.icon);
			content.createSpan({ text: opts.label ? opts.label(v) : v });
			const x = pill.createDiv({ cls: "multi-select-pill-remove-button", attr: { role: "button", "aria-label": `Remove ${v}`, tabindex: "0" } });
			setIcon(x, "x");
			const drop = () => {
				// The keyboard was on this x: it goes to the next pill's x, else to the box to type in.
				const was = x.doc.activeElement === x;
				const at = Array.from(box.querySelectorAll(".multi-select-pill-remove-button")).indexOf(x);
				void Promise.resolve(opts.remove(v)).then(() => {
					draw();
					if (!was) return;
					// The settings page may draw this row anew: find it again by its box.
					window.setTimeout(() => {
						const row = box.isConnected ? box : x.doc.querySelector<HTMLElement>(`.sw-pills[data-sw-pills="${CSS.escape(opts.placeholder)}"]`);
						if (!row) return;
						const xs = Array.from(row.querySelectorAll<HTMLElement>(".multi-select-pill-remove-button"));
						(xs[at] ?? xs[at - 1] ?? row.querySelector<HTMLElement>("input"))?.focus();
					}, 50);
				});
			};
			x.addEventListener("click", drop);
			x.addEventListener("keydown", (e) => {
				if (e.key === "Enter" || e.key === " ") {
					e.preventDefault();
					drop();
				}
			});
			box.insertBefore(pill, input);
		}
	};

	const take = async (typed: string) => {
		const v = opts.clean(typed);
		input.value = "";
		if (!v || opts.values().includes(v)) return;
		await opts.add(v);
		draw();
	};

	box.appendChild(input);
	box.addEventListener("click", (e) => {
		if (e.target === box) input.focus();
	});
	const suggest = new PillSuggest(app, input, opts);
	suggest.onSelect((v) => {
		suggest.close();
		void take(v);
	});
	input.addEventListener("keydown", (e) => {
		// Enter or a comma adds what is typed. A suggestion that is picked with Enter is added by onSelect.
		// A list of suggestions is open: Enter picks the highlighted one there, not the typed text.
		const listOpen = e.key === "Enter" && !!activeDocument.querySelector(".suggestion-container .suggestion-item");
		if ((e.key === "Enter" || e.key === ",") && input.value.trim() && !listOpen) {
			e.preventDefault();
			void take(input.value);
		} else if (e.key === "Backspace" && !input.value) {
			const all = opts.values();
			const last = all[all.length - 1];
			if (last) void Promise.resolve(opts.remove(last)).then(draw);
		}
	});
	// Leaving the box keeps what was typed. Wait a moment: a click on a suggestion also leaves the box,
	// and then the picked suggestion is added, not the half-typed text.
	input.addEventListener("blur", () => {
		window.setTimeout(() => {
			if (input.value.trim() && activeDocument.activeElement !== input) void take(input.value);
		}, 200);
	});
	draw();
}
