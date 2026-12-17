// Internal links in what this plugin draws work as in a note: a click opens the note, Ctrl or Cmd opens it
// in a new tab, a middle click too, and the mouse over it with Ctrl or Cmd shows Obsidian's page preview.
import { type App, type HoverParent, Keymap } from "obsidian";

/** The name Page preview knows this plugin's links by (Settings, Page preview). */
export const HOVER_SOURCE = "spaced-writing";

/** `opened` runs after a click opens a note: a modal closes itself there. */
export function wireLinks(app: App, el: HTMLElement, sourcePath: string, hoverParent: HoverParent, opened?: () => void) {
	el.querySelectorAll<HTMLAnchorElement>("a.internal-link").forEach((a) => {
		const href = a.dataset.href ?? a.getAttribute("href") ?? "";
		if (!href) return;
		a.addEventListener("click", (e) => {
			e.preventDefault();
			e.stopPropagation();
			void app.workspace.openLinkText(href, sourcePath, Keymap.isModEvent(e));
			opened?.();
		});
		a.addEventListener("auxclick", (e) => {
			if (e.button !== 1) return;
			e.preventDefault();
			void app.workspace.openLinkText(href, sourcePath, "tab");
			opened?.();
		});
		a.addEventListener("mouseover", (e) => {
			app.workspace.trigger("hover-link", { event: e, source: HOVER_SOURCE, hoverParent, targetEl: a, linktext: href, sourcePath });
		});
	});
}
