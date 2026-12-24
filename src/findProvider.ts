// Your topics in the Clips plugin's Find and cite.
//
// Clips asks every plugin that can be searched with the workspace event "obsi:providers" when its picker opens.
// Spaced Writing answers with a provider; Clips calls items() once, searches and ranks the topics next to your
// clips, and Enter puts in the same heading as Insert a topic heading. Nothing runs until then,
// and topics come from Obsidian's own cache of your notes, never a read. Without Clips, nothing asks.
//
// The shapes are the ones in Clips' src/find.ts. Keep them in step. Highlights and quotes are left to Clips: it
// has them already.
import { getAllTags, type Editor, type EventRef, type Events } from "obsidian";
import type SpacedWritingPlugin from "./main";
import { inlinePlacement } from "./cite";
import { putHeading, safeCursor, topicHeading, topicLinkFor } from "./topicPicker";

export const FIND_EVENT = "obsi:providers";

export type FindMode = "enter" | "shift" | "alt" | "mod";

export interface FindContext {
	path: string;
	links: string[];
	tags: string[];
}

export interface FindItem {
	id: string;
	icon: string;
	kind: string;
	title: string;
	text?: string;
	source: string;
	date?: number;
	tags?: string[];
	paths?: string[];
	here?: boolean;
	group?: string;
	cite(editor: Editor, mode: FindMode): void;
	block?(fromPath: string, level: number): string;
}

export interface FindProvider {
	v: 1;
	id: string;
	name: string;
	keys: Partial<Record<FindMode, string>>;
	items(ctx: FindContext): FindItem[];
}

export function topicProvider(plugin: SpacedWritingPlugin): FindProvider {
	return {
		v: 1,
		id: "spaced-writing",
		name: "Spaced Writing",
		keys: { enter: "heading", shift: "link", mod: "open" },
		items(ctx) {
			const { metadataCache, vault, workspace } = plugin.app;
			// What the note you write links to already, with the heading when there is one: "Heart.md#Chambers".
			const linked = new Set<string>();
			const at = ctx.path ? vault.getFileByPath(ctx.path) : null;
			for (const l of at ? [...(metadataCache.getFileCache(at)?.links ?? [])] : []) {
				const [note, sub] = l.link.split("#");
				const to = metadataCache.getFirstLinkpathDest(note, ctx.path);
				if (to) linked.add(sub ? `${to.path}#${sub}` : to.path);
			}
			const out: FindItem[] = [];
			for (const t of plugin.allTopics()) {
				const f = t.file;
				if (!f || t.obsi) continue;
				const cache = metadataCache.getFileCache(f);
				const heads = t.part ? [] : (cache?.headings ?? []).map((h) => h.heading);
				const aliases = cache?.frontmatter?.aliases as unknown;
				out.push({
					id: `spaced-writing:${t.id}`,
					icon: "pen-line",
					kind: "Topic",
					title: t.title,
					text: [...heads, ...(Array.isArray(aliases) ? aliases.map(String) : typeof aliases === "string" ? [aliases] : []), f.basename].join("\n"),
					source: f.parent && !f.parent.isRoot() ? `Topic · ${f.parent.name}` : "Topic",
					group: "Topics",
					date: f.stat.mtime,
					tags: cache ? (getAllTags(cache) ?? []).map((x) => x.replace(/^#/, "")) : [],
					paths: [f.path],
					here: linked.has(t.part ? `${f.path}#${t.part}` : f.path),
					cite(editor, mode) {
						if (mode === "mod") return void workspace.openLinkText(t.part ? `${f.path}#${t.part}` : f.path, ctx.path, false);
						if (mode === "shift") {
							// After the words you selected (Find and cite searched by them), never over them.
							const at = safeCursor(editor);
							const line = editor.getLine(at.line);
							const put = inlinePlacement(topicLinkFor(t, plugin.app, ctx.path), line.slice(0, at.ch), line.slice(at.ch), at.moved);
							editor.replaceRange(put.text, at);
							editor.setCursor(editor.offsetToPos(editor.posToOffset(at) + put.text.length));
							return editor.focus();
						}
						putHeading(editor, topicHeading(t, 2, plugin.app, ctx.path));
						editor.focus();
					},
					// A heading under Gather's group heading, so you write under each topic.
					block: (from, level) => topicHeading(t, level + 1, plugin.app, from),
				});
			}
			return out;
		},
	};
}

/** Answers Clips when its Find and cite opens. Registered on the plugin, so it stops when this plugin is off. */
export function listenForFind(plugin: SpacedWritingPlugin): EventRef {
	const provider = topicProvider(plugin);
	return (plugin.app.workspace as Events).on(FIND_EVENT, (register: unknown) => {
		if (typeof register === "function") (register as (p: FindProvider) => void)(provider);
	});
}
