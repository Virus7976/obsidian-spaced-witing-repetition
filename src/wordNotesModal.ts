// Before any word note is written: which words, what happens to each, and with which AI. You pick, then start.
import { Modal } from "obsidian";
import type SpacedWritingPlugin from "./main";
import type { ObsiItem } from "./obsi";

export interface WordNotePlan {
	o: ObsiItem;
	path: string;
	/** new: no note yet. again: a note this plugin made with the main AI; the heavy AI makes it again. */
	what: "new" | "again";
	by?: string;
}

export class WordNotesModal extends Modal {
	private stop = false;
	private running = false;

	constructor(
		private plugin: SpacedWritingPlugin,
		private plan: WordNotePlan[],
		private kept: number,
	) {
		super(plugin.app);
	}

	onOpen() {
		this.setTitle("Make word notes");
		this.modalEl.addClass("sw-wordnotes-modal");
		const { contentEl } = this;
		const h = this.plugin.ai.heavy();
		const s = this.plugin.settings;
		const how = contentEl.createDiv({ cls: "sw-wordnotes-how" });
		how.createEl("p", {
			text: h
				? `AI (${h.t.model} on ${h.t.app || h.t.provider}) writes one note for each word you pick, in the "${s.wordFolder}" folder: every real meaning with an example, how to use it, common mistakes, close words and roots. Each word is one AI call.`
				: "Set up AI first: Settings → AI check.",
		});
		how.createEl("p", {
			cls: "sw-muted",
			text: `It changes nothing outside "${s.wordFolder}". There, it only makes new notes, or makes again a note it made itself that you have not changed.${this.kept ? ` ${this.kept} ${this.kept === 1 ? "note is" : "notes are"} yours or changed by you, and ${this.kept === 1 ? "is" : "are"} left as ${this.kept === 1 ? "it is" : "they are"}.` : ""}`,
		});
		if (!this.plan.length) {
			contentEl.createEl("p", { text: "Every saved word has its note. Nothing to do." });
			return;
		}
		const picked = new Set(this.plan.map((p) => p.path));
		const bar = contentEl.createDiv({ cls: "sw-wordnotes-bar" });
		const all = bar.createEl("button", { text: "Pick none", attr: { type: "button" } });
		const list = contentEl.createDiv({ cls: "sw-wordnotes-list" });
		const boxes: HTMLInputElement[] = [];
		for (const p of this.plan) {
			const row = list.createEl("label", { cls: "sw-wordnotes-row" });
			const box = row.createEl("input", { type: "checkbox" });
			box.checked = true;
			boxes.push(box);
			row.createSpan({ cls: "sw-wordnotes-word", text: p.o.word });
			row.createSpan({ cls: "sw-wordnotes-what", text: p.what === "new" ? "New note" : `Make again (made by ${p.by})` });
			box.addEventListener("change", () => {
				if (box.checked) picked.add(p.path);
				else picked.delete(p.path);
				update();
			});
		}
		const foot = contentEl.createDiv({ cls: "modal-button-container" });
		const status = foot.createSpan({ cls: "sw-wordnotes-status" });
		const go = foot.createEl("button", { cls: "mod-cta", attr: { type: "button" } });
		const update = () => {
			go.setText(`Make ${picked.size} ${picked.size === 1 ? "note" : "notes"}`);
			go.disabled = !picked.size || !h;
			all.setText(picked.size ? "Pick none" : "Pick all");
		};
		all.addEventListener("click", () => {
			const on = !picked.size;
			this.plan.forEach((p, i) => {
				boxes[i].checked = on;
				if (on) picked.add(p.path);
				else picked.delete(p.path);
			});
			update();
		});
		update();
		go.addEventListener("click", () => {
			if (this.running) {
				this.stop = true;
				go.disabled = true;
				go.setText("Stopping…");
				return;
			}
			this.running = true;
			for (const b of boxes) b.disabled = true;
			all.disabled = true;
			go.setText("Stop");
			go.removeClass("mod-cta");
			const todo = this.plan.filter((p) => picked.has(p.path)).map((p) => p.o);
			void this.plugin
				.makeWordNotes(todo, (done, made) => status.setText(`${done} of ${todo.length} done, ${made} made…`), () => this.stop)
				.then((made) => {
					this.running = false;
					status.setText(made ? `Made ${made} ${made === 1 ? "note" : "notes"} in ${s.wordFolder}.` : `No note was made. ${this.plugin.ai.lastError}`);
					go.setText("Done");
					go.disabled = false;
					go.addClass("mod-cta");
					go.onclick = () => this.close();
				});
		});
	}

	onClose() {
		this.stop = true;
		this.contentEl.empty();
	}
}
