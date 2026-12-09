// Insert topic heading: pick a topic, get a heading that links to it.
import { FuzzySuggestModal, type App } from "obsidian";
import type { Topic } from "./view";

/** "## [[2026-12-08_school_Heart_v1#Chambers|Chambers]]": a link to the part, with its name to show. */
export function topicHeading(t: Topic): string {
	if (t.obsi) return `## ${t.obsi.word}`;
	if (!t.file) return `## ${t.title}`;
	const name = (t.part ?? t.title).replace(/[[\]|#]/g, " ").trim();
	const target = `${t.file.basename}${t.part ? `#${t.part}` : ""}`;
	return `## [[${target}${name && name !== target ? `|${name}` : ""}]]`;
}

export class TopicPicker extends FuzzySuggestModal<Topic> {
	constructor(
		app: App,
		private topics: Topic[],
		private onPick: (t: Topic) => void,
	) {
		super(app);
		this.setPlaceholder("Which topic are you writing about?");
	}
	getItems(): Topic[] {
		return this.topics;
	}
	getItemText(t: Topic): string {
		return t.part ? `${t.title.split(": ")[0]}: ${t.part}` : t.title;
	}
	onChooseItem(t: Topic) {
		this.onPick(t);
	}
}
