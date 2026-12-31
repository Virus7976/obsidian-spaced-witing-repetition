// Choose a film to write about: search your films from Reel, the one you watched last first.
import { FuzzySuggestModal, type App, type FuzzyMatch, moment } from "obsidian";
import type { Film } from "./films";
import { vimKeys } from "./topicPicker";
import { pickerKeys } from "./pickerKeys";
import { focusBack } from "./focusBack";

const TYPE_HINT = "Which film do you want to write about? (Tab: move with j and k)";
const MOVE_HINT = "j and k move, l or Enter picks, i to type";

export class FilmPicker extends FuzzySuggestModal<Film> {
	constructor(
		app: App,
		private films: Film[],
		private onPick: (f: Film) => void,
	) {
		super(app);
		this.setPlaceholder(TYPE_HINT);
		vimKeys(this.inputEl, (on) => this.setPlaceholder(on ? MOVE_HINT : TYPE_HINT));
		this.emptyStateText = "No film matches. Try fewer letters.";
		this.setInstructions(pickerKeys("put it at the top of your list"));
	}
	getItems(): Film[] {
		return this.films;
	}
	getItemText(f: Film): string {
		return f.year ? `${f.title} (${f.year})` : f.title;
	}
	renderSuggestion(m: FuzzyMatch<Film>, el: HTMLElement) {
		el.addClass("mod-complex");
		const content = el.createDiv({ cls: "suggestion-content" });
		super.renderSuggestion(m, content.createDiv({ cls: "suggestion-title" }));
		const f = m.item;
		const day = f.seen ? moment(f.seen, "YYYY-MM-DD").format("ll") : "";
		const note = f.unmarked ? "Not marked as watched" : [day && `Watched ${day}`, f.rating && `${f.rating} ★`].filter(Boolean).join(" · ");
		if (note) content.createDiv({ cls: "suggestion-note", text: note });
	}
	onChooseItem(f: Film) {
		this.onPick(f);
	}

	onClose() {
		super.onClose();
		focusBack(this.app);
	}
}
