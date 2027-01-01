# What's new

## 0.21.1 (1 Jan 2027)

- The Writing pane tells Sidebar Jump that the number keys are its grades (1 Wrong, 2 Right), so they never turn into a count such as 3j.

## 0.21.0 (31 Dec 2026)

**A shorter command list.** 9 commands instead of 21: the ones you repeat or bind a key to. The suggested keys (Alt+W, Alt+H, Alt+C, Alt+D, Alt+K) all stay.

Removed from the command palette, and how to reach each now (a hotkey you set on one of these stops working):

- Write about the film in the list, Another question about the film, Another film to write about, Choose a film to write about: the buttons in the film box in the side bar.
- New topic note, Add a note or folder to write about, Start a new list: the buttons in the side bar.
- Insert a topic heading: a topic's menu in the side bar.
- Review the quote at the cursor, Remove check colors: the right-click menu in the note (the Menu key opens it).
- Pick an emoji for this note: new in a topic note's menu (file list, or the tab's ⋮ menu).
- Make word notes for my words: Settings → AI check → Word notes.

## 0.20.0 (31 Dec 2026)

**No mouse needed.**

- Keys 1 and 2 grade Wrong and Right in the pane again, with Sidebar Jump on.
- Alt+C checks the topic under the cursor, not the first one in the list.
- My words opens on the list. / goes to the search box, Esc comes back to the list, and x deletes a word (Undo is in the note).
- x on a word, highlight or quote row in the pane deletes it. Topic notes are never deleted.
- After every window, menu and button, the keyboard goes back to where you were. Esc closes "Explain this word".
- The Menu key opens one menu, not two.
- The emoji grid moves with the arrow keys.
- New commands: New topic note, Add a note or folder to write about, Another question about the film, Another film to write about.
- Pickers show no key hints on a phone.

## 0.19.0 (24 Dec 2026)

- **Review a clip or a film quote.** On a quote from Clips, Reel or an Obsi app, run **Review the quote at the cursor**, or right-click it and pick **Review this quote**. It goes into your list as a quote, saved in Cards.md, so the Obsi apps have it too. It works from the quote, your note under it, or its context.
- **Pickers say their keys the same way as Obsidian's.** Every picker shows ↑↓ to navigate, ↵ and what it does, and esc to dismiss. The model picker has them now too.
- **Insert a topic heading** says Ctrl+Enter opens the note in a new tab, which is what it does.
- **Sidebar Jump** starts on the topic you write about now, and scrolls the list. In My words, j and k stop on each word and Enter opens it. In What's new, { and } go from one version to the next. The back button of a saved check works with q. In the classic list, each question is one stop.

## 0.18.0 (24 Dec 2026)

- **Fuzzy on phone.** Tap Fuzzy on a highlight or word in an Obsi app's quick look, and its row here says **Fuzzy on phone**, in place of its kind. Point at it to see when. It goes once you write about it here.
- **A quote or highlight goes in as a citation.** **Cite it in your note** on a quote puts its first words as the heading, the quote, and its source linked to the highlight in its note (`[[Note#^hl-…|Source]]`). Write under it.
- **Open where it was highlighted.** A highlight from an Obsi app has **Open note** when its note is in the vault, and **Open where it was highlighted** in its menu. It opens at the highlight. Found by the block id the app writes, so no note is read.
- **Your topics in Find and cite.** With the **Clips** plugin on, its **Find and cite** finds your topics next to your clips. Enter puts in the same heading as **Insert a topic heading**, Shift+Enter a link inside your sentence, Ctrl+Enter opens the note. Topics your note links to come first. **Gather** in Clips can add topics to its outline, each a heading to write under. Nothing runs until you open it, and nothing changes without Clips.
- **Insert a topic heading** is the new, shorter name of Insert a heading that links to a topic. Your hotkey stays.
- **A heading under a paragraph gets a blank line above it**, the same as a quote from Clips or Reel. The cursor goes under the heading, ready to write.
- **Insert a topic heading with no topics yet** says how to add one.
- **Each row says where it is from and when it is due.** Point at the label on the right: "Word from Dune. Due in 3 days (Tue, 29 Dec)." A picture not checked yet keeps its note's name hidden.
- **Insert a topic heading has the keys of Find and cite.** Enter puts in a heading, Shift+Enter a link inside your sentence, Ctrl+Enter opens the note. Each topic shows where it is from and when it is due, and the keys show at the bottom.
- **A filter that hides everything says so**, with a **Show all** button, in place of an empty list.
- **Choose a film** shows its keys at the bottom, like Obsidian's own pickers.
- **Explain this word** is the new name of Explain the word under the mouse: it also works at the cursor. Your hotkey stays.
- **On a phone**, the film's icon buttons and the close button on a word check are big enough to tap.
- **Fixes:** a link from Find and cite goes after the words you selected instead of over them. A topic heading never goes into a note's properties at the top (a note just opened puts it at the end) or inside a code block. A link to a part whose heading has `|`, `#`, `^` or brackets now opens that part, and links follow your link settings, with the folder when two notes share a name.
- `main.js` is smaller: 293 KB, was 452 KB. What's new keeps the last versions; the rest is on GitHub.

## 0.17.1 (22 Dec 2026)

- **A film you just watched in ObsiTube is in the list**, also before Reel has it.
- **The words in a quote are not checked as yours.** This is for quotes from the **Clips** plugin too, and for any plain quote or quote callout in your text.
- **Check my words works from a blank line.** After you put a quote in, the cursor is on an empty line: the check now reads what you wrote under the heading.

## 0.17.0 (22 Dec 2026)

- **What does this quote mean to you?** A quote from the film now shows above its question, and you answer with your words. The quote goes into your note too, above your text. Its words are not checked as yours.
- **Choose a film.** Just watched one? Click the search icon under the film, or use the command **Choose a film to write about**. The one you watched last is on top. The film you choose stays until you write about it.
- **Quotes come from your reviews too.** Lines you wrote down in Reel, such as “Nash: Infinite.” or words in quote marks, are used next to your ObsiTube highlights. A quote is never made up.
- **Your own old words come back.** “You wrote this. Do you still think so?”, with the day you wrote it.
- **More questions**, from what Reel knows: the director, the kind of film, two characters, how many times you watched it, and the end. **Another question** (the question icon) gives a new one for the same film, and none comes twice until you had them all.
- **A film you watched this week comes first**, while you still remember it well.

## 0.16.0 (22 Dec 2026)

- **Write about a film.** Each new list now starts with one film or series you watched, with its poster and a question. Click **Write about it**: a heading that links to the film goes into your note. Write there with a few words from your list, so you practice the words and remember the film. The films come from the **Reel** plugin. With no film notes, nothing shows. Turn it off in Settings → Writing → Order.
- **A quote you saved can be the question.** When you highlighted lines of the film in ObsiTube, one of them can come up. A quote is never made up.
- **Another film** (the round arrow) brings a different one, and the one you passed on waits two weeks. A film you wrote about comes back only after all the others.
- **Reel shows what you wrote.** With Reel 0.9.88 or newer, your text shows on the film’s page. It stays in your note: there is no copy.

## 0.15.8 (22 Dec 2026)

- **A Right result says why.** It no longer only defines the word: it quotes your words and says what the word does in your sentence.

## 0.15.7 (22 Dec 2026)

- **Almost comes back tomorrow.** A word you used almost right came back in weeks when you knew it well before. Now it comes back the next day. The card also said Marked Wrong for an Almost: it now says Marked Almost.
- **Each word result shows its Meaning and a link to its Word note.** Click to open the note, Ctrl-click for a new tab, Ctrl + hover for a preview.
- **Better fixes.** AI rebuilds your sentence around the word, in the way people most often use it, and keeps what you meant. It now reads the How to use it and Common mistakes parts of your word note. It also no longer copies its own example into what it says about your sentence.
- **An apostrophe mistake alone is not Almost.** courtesan’s for courtesans is spelling: the use is Right, and the right spelling shows.

## 0.15.6 (22 Dec 2026)

- **A calm list.** The rows move only when you do something that should move them: a new list, Alt+K, going to another heading, writing a new word in your section, or a change in the filter menu. Grading a row, the mouse leaving the side bar, and a missed word coming back no longer move anything: only the row’s label changes. The next time the list moves, done ones go down and missed ones go up.

## 0.15.5 (22 Dec 2026)

- **A word you miss is the next one up.** Mark it Wrong and it stays near the top (Wrong · 10m) instead of going to the bottom. When it comes back, it says **Missed** in red and comes before the other due words, also in a new list and for words you missed in an Obsi app. Fuzzy (Almost) already comes back sooner than Right.
- **The list no longer jumps after Alt+K.** The words you checked go to the top at once and stay there. Before, they went to the bottom first and jumped back to the top a moment later.

## 0.15.4 (21 Dec 2026)

- **A shorter form of a saved word now counts.** You saved didactically and wrote didactic: that is a use of the word now, so it gets its color and result, and the next word comes to the top. The same for obliquely and oblique, pedagogically and pedagogical.

## 0.15.3 (21 Dec 2026)

- **New setting: On top while you write** (Settings → Writing → Order, and in the side bar’s Sort menu as Next word on top). Next word, the new default: the next word you have not written is always the top row, so it changes to a new one each time you write the top word. The words you used in this section come right under it, with their results. Words of this section: those words stay on top, as in 0.13.62 to 0.15.2.

## 0.15.2 (21 Dec 2026)

- **Due first now always puts due words first.** A word that is not due until a later day (in 4d) could sit between due words after words joined the list during the day. Now those go after the due ones, soonest first.

## 0.15.1 (20 Dec 2026)

**Part of the Obsi family**

- **Settings → Obsi apps now always shows**, with Part of the Obsi family at the end: the other Obsi apps and plugins, one line each and a Get it button. The settings for words and reviews still show only when the apps' files are in your vault.
- **The README shows the whole family** and how the apps and plugins work together.

## 0.15.0 (19 Dec 2026)

**Ready for everyone**

- **Saved settings can never break the plugin.** A setting with the wrong kind of value now falls back to its default, so a broken or hand-edited data.json still loads.
- **The side bar opens after the welcome window**, so a new user sees where to start.
- **The side bar draws 9 times faster** in a vault with hundreds of topics.
- **AI never waits for ever.** A service that does not answer stops after 3 minutes (7 for a model that thinks first) and the card says so. The model list and spelling suggestions also stop waiting.
- **Turning the plugin off removes everything it added**, and turning it on again works the same as before.

**Bug reports**

- **Record note jumps is now a setting**, off by default: Settings → Reminders and keys → Bug reports. Turn it on only if a note jumps to its top by itself, then send jump-log.json with your report.

**Help**

- The README has new screenshots and explains the side bar keys, the right-click menu, word cards and what to do if something goes wrong.

## 0.14.0 (17 Dec 2026)

**Word cards**

- **A word card uses its word note.** The meaning that fits the sentence where you met the word, how to say it, and the close words come from your note in Words. The card links to the note: click to open, Ctrl-click for a new tab, Ctrl + hover for a preview.
- **No junk "Like:" words.** They came from a lookup that returns any word used near yours. Now only real synonyms show.
- **Quotes and meanings end at whole words.** A quote keeps the sentences around your word, with … where it is cut. A meaning an app saved cut off goes back to its last whole sentence.

**Native look**

- **The side bar works like the File explorer.** Rows, keys (arrows, Home, End, Enter, Space, Escape), a right-click menu on every row, and Obsidian’s own buttons and tooltips.
- **Windows and commands are native.** New topic note, Pick an emoji, Make word notes and the welcome window use Obsidian’s own rows and buttons. Every command has an icon. The right-click menu in a note has Explain this word, which also works on a phone.

**Fixes**

- Words were missing from the first list after Obsidian starts.
- Words went away for a moment while a phone synced.
- AI no longer makes a note for an old word that came back after a sync.
- A word note is never written over just after you edit it. Failed saves now show a notice.
- The Explain pop-up no longer cuts text on the right.

## 0.13.65 (13 Dec 2026)

- **The filter menu shows Words again.** It counted the kinds only when the side bar was drawn. If your words loaded after that, Words was missing from Show. Now it counts each time you open it.

## 0.13.64 (13 Dec 2026)

- **A logger for notes that jump to the top.** When the cursor or the view of a note goes to its top by itself, Spaced Writing saves what happened just before: the last commands, keys, focus moves and leaf changes, and the code that moved the cursor. It is in `.obsidian/plugins/spaced-writing/jump-log.json`. No note text is saved.

## 0.13.63 (13 Dec 2026)

- **Start a new list keeps your place.** If the note jumps to its top while the list is made, your cursor and scroll go back to where they were.

## 0.13.62 (13 Dec 2026)

- **The words of your section go on top.** Put your cursor under a heading such as "#6 Vocab". The saved words you used there move to the top of the list, in the order they are in your text, with their results. Under another heading, the list follows. This is part of "Topic under the cursor on top" in the Sort menu.
- **The list no longer stays frozen.** Since 0.13.60 the rows stayed still while the mouse was over the side bar, also when it only rested there. Now they stay still only while you click or type in the side bar, or move the mouse over it.

## 0.13.61 (13 Dec 2026)

- **Skip no longer moves your cursor to the top.** When Skip took an empty question out of your note, it wrote the whole note again. Now it changes only that part.
- With Sidebar Jump 1.7.3, a note keeps its place after Alt+Tab or a click in the side bar.

## 0.13.60 (13 Dec 2026)

- **Rows stay still while you use the list.** A row you grade or open no longer jumps away under your mouse. While your mouse or keyboard is in the side bar, every row stays where it is. When you go back to your note, the done ones move to the bottom.
- **The topic under your cursor is on top only in its own note.** In another note, it goes back into its place in the list.
- **New: remove check colors.** Right-click in a note, then **Remove check colors in this note**. Select some text first to take them off only there. There is a command for it too. Your own highlights stay, and one Undo brings the colors back.

## 0.13.59 (13 Dec 2026)

- **Menus work with the keyboard again.** With Sidebar Jump on, `j` and `k` moved two rows in the filter menu. Now they move one.
- **Enter opens a menu inside a menu**, such as Show, Tag or Sort, as `l` and the right arrow do. Before, Enter closed every menu, or opened the filter menu again.

## 0.13.58 (12 Dec 2026)

- **A highlight shows its context.** ObsiRead and ObsiTube can now save a few sentences with each highlight: who speaks, what happens, and why it matters. When you open or review the highlight in the side bar, this shows under it as Context.

## 0.13.57 (12 Dec 2026)

- **Enter opens the filter menu.** The filter button at the top of the side bar works with Enter and Space, like the other buttons.
- **The keyboard stays on a top button** when the side bar draws again.

## 0.13.56 (12 Dec 2026)

- **Add a word from My words.** Search finds no word: press Enter, or click Add, and Add a word opens with what you typed. It finds the right spelling too. A + button beside the search does the same.

## 0.13.55 (11 Dec 2026)

- **A word AI found off is no longer marked Right.** When AI said "almost" and its reason said the meaning fits, but then named a problem ("fits himself, but ... not clothing"), the word was turned into Right. Now it stays Almost.
- **Change a grade from Check my words.** Open a word that Check my words graded: under what AI said, a Change to Right (or Wrong) button shows.

## 0.13.54 (10 Dec 2026)

- **Check a topic again after you grade it.** Make your writing better and press Check my words again. The new AI check shows. The grade stays, and you can change it.
- **Click a graded row to read it again.** It opens with its grade and a Change button. Before, a click erased the grade.
- **Words in review get no stray answer.** A word or card no longer takes the paragraph at your cursor as its answer, so no AI check runs on text about something else.
- **Learning cards come back on time.** A card you got wrong comes back in the list also while a graded topic is open. The topic you are reading is never reset under you.
- **Clear filters keeps your list** when only the sort changed.
- **Sort menu:** "Topic under the cursor on top" and "Done ones at the bottom" are there too, for the Due first sort.

## 0.13.53 (10 Dec 2026)

- **Vocab review works again.** You grade a word, it goes to the bottom, and the next word opens. 0.13.52 kept the graded word open on top.
- **Check my words closes the words it grades again.** In 0.13.52 they all stayed open.
- **New settings** in Writing: **After you grade** (Auto, Next one, Keep open, Close), **Topic under the cursor on top**, and **Done ones go to the bottom**. Auto keeps a topic you checked from your writing open, and opens the next word or card when you review in the side bar.

## 0.13.52 (10 Dec 2026)

- **A topic stays open after you grade it.** You can still read it. It closes when you go on to another topic's heading.
- **Change a grade any time.** A graded topic has a "Change to Right" (or Wrong) button, also after you press OK, as long as it is in the list.

## 0.13.51 (10 Dec 2026)

- **Old AI answers come back.** When Obsidian restarts, or the list is made again, the list forgets AI's answers. Now, when your cursor goes back under a heading you checked, and the writing there did not change, the AI answer shows again. AI is not asked again.

## 0.13.50 (10 Dec 2026)

- **A checked topic stays on top.** It no longer jumps down right after a check. It goes down only when you move the cursor under the heading of another topic. A heading with no topic, like Links or Vocab, keeps it on top. Changes to the note, like the colors a check adds, never move it.

## 0.13.49 (10 Dec 2026)

- **Vim keys in the topic search box.** Ctrl+J and Ctrl+K move at any time. Or press Tab: then j and k move, l picks, and i goes back to typing. The box gets a colored edge while j and k move.

## 0.13.48 (10 Dec 2026)

- **The side bar follows your cursor.** The topic of the heading your cursor is under is on top, in every paragraph under that heading. Go back to a heading you are done with, and its topic comes back to the top, open, so you see its result again. It goes down only when the cursor is under another heading.

## 0.13.47 (10 Dec 2026)

- **Done topics go to the bottom by themselves.** The topic you write about now stays on top. When the cursor goes to another heading, it moves to the bottom of the list. No new list is needed. (Sort: Due first.)
- **The topic search box matches the side bar.** Same topics, same order, with your filters.

## 0.13.46 (10 Dec 2026)

- **A cleaner filter menu.** Three groups, each opens to the side: Show (which kind), Tag, and Sort. Each shows what is picked now, like "Tag: Without #ai-made". Only due and Hide answered stay on top. Clear filters puts everything back.
- **Filter out a tag.** Each tag has "Only #tag" and "Without #tag". Pick "Without #ai-made" to hide every AI note.
- **Vim keys in the menu.** j and k move, l opens a group or picks, h goes back.

## 0.13.45 (10 Dec 2026)

- **Word notes are tagged ai-made.** Every word note AI writes gets the tag `ai-made`, so you can find or filter out AI notes with `tag:#ai-made`. Word notes you already have get the tag too, once, when Obsidian starts.

## 0.13.44 (10 Dec 2026)

- **Almost and Wrong now teach.** The why says what your sentence says now, what the mistake is, and what the word really means. The fix changes only what the mistake needs.
- An "Almost" whose why only says the meaning fits is now Right. A spelling mistake alone stays Right, with the spelling shown.

## 0.13.43 (10 Dec 2026)

- **Checking many words works.** Before, a paragraph with many saved words could fail with "AI's answer could not be read". Now AI checks at most 5 words a call, all at the same time. If an answer is cut off, the words that came back whole still show.

## 0.13.42 (9 Dec 2026)

- **Better AI grading.** AI checks your answer against your note first. It can still use what it knows: it always catches a wrong fact, and it asks for a point that is not in your note only when the question clearly needs it. It never marks you down for what the question already says.

## 0.13.41 (9 Dec 2026)

- **AI grades only on what your note says.** It no longer marks you down for facts that are not in your note, or for things the question already says. Answers are checked again with this rule.

## 0.13.40 (9 Dec 2026)

- **The topic search box uses the side bar order.** The topics in your side bar list come first, in the same order. Every other topic comes after them.

## 0.13.39 (9 Dec 2026)

- **No more Start button.** When topics are waiting, the side bar shows the list by itself.

## 0.13.38 (9 Dec 2026)

- **Insert a heading that links to a topic.** Point at a topic in the side bar and press your hotkey: its linked heading goes in at the cursor. With the mouse anywhere else, a search box opens: type part of the topic, then press Enter. Set the hotkey in Settings → Hotkeys.
- Word notes: no more made-up mistakes, and the Sources part says the examples are from AI.

## 0.13.37 (9 Dec 2026)

- **A heading named like a file finds its topic.** "2026-12-09_school_Heart-valves_v1" now checks your writing against the Valves part of your Heart note.
- **A link in a heading makes it sure.** Write the heading as a link to the part, like `## [[2026-12-08_school_Heart_v1#2 Valves that separate atrium from ventricle|Heart valves]]`. Then the plugin checks against that part, with no guessing.
- **A word used twice is checked twice.** Before, only its first use under a heading was checked. Each use now gets its own color. The side bar shows the worst one.
- The Make word notes window fits in a small window. Its button always shows.

## 0.13.36 (9 Dec 2026)

- **The heavy AI has its own settings page.** Settings → Spaced Writing → AI check → Heavy AI. Pick the service, link the key from Obsidian's keychain, type the model, then click Test and use it. No more pop-up window.
- How much it thinks for a word note is on that page too.

## 0.13.35 (9 Dec 2026)

- **Word notes say where each part comes from.** The plugin gets the word's real dictionary entry (Wiktionary) first and gives it to AI. Each meaning is marked: from the dictionary, with a link, or from AI. A Sources part at the bottom says what is from where.
- **How much AI thinks for a word note**: Auto (the model decides), Off, A little, A lot, or As much as it can. Settings → AI check → Word notes.
- **The AI setup window is clean now**, with Obsidian's own setting rows. For the heavy AI, the service with a key comes first.

## 0.13.34 (9 Dec 2026)

- **DeepSeek works.** Its new models think first unless told not to, so the test call ran out of room and gave no answer. Quick jobs now ask DeepSeek not to think; word notes ask for a little thinking. The DeepSeek model to start with is now deepseek-flash.

## 0.13.33 (9 Dec 2026)

- **Picking a kind in the list menu (like Words) shows every one of that kind**, not only the ones due. Due ones come first, then new ones, then the rest with when they come back ("in 5d").
- New **Only due** in the list menu: hides the ones that are not due yet.

## 0.13.32 (9 Dec 2026)

- **Word notes are never made on their own any more.** **Make word notes** (Settings → AI check → Word notes, or the command) first shows each word, if it gets a new note or is made again, which AI writes it and where. You pick the words, then click Make. Stop any time.
- New setting **Make a note when I add a word** (off by default): a new saved word gets its note, and only a new note.

## 0.13.31 (9 Dec 2026)

- **Word notes.** One note for each saved word, in the `Words` folder: every real meaning with an example, how to use it, common mistakes, close words, roots and more examples. Alt+K uses the note as its reference, so a word used in another real meaning is not marked down.
- **A heavy AI for the big jobs** (Settings → AI check → Word notes → Set up a heavy AI). A stronger model, like DeepSeek, writes the word notes. Your main AI still does the quick checks. Without a heavy AI, the main AI writes them.
- **Make word notes by itself** (off by default): on a computer, now and then, 10 at a time. Or run **Make word notes for my words**.
- **Safe**: it writes only in the word notes folder. It makes new notes, and makes again only a note it wrote itself, when you have not changed it. A note you made or changed is never touched.
- The Explain the word pop-up has **Open word note** or **Make word note**.

## 0.13.30 (9 Dec 2026)

- **Alt+K gives AI every real meaning of each word**, from the free dictionary (kept after the first time). So "a cardinal sin" is Right even when you saved cardinal as a number. Only a few short meanings are sent, and none for a word with one meaning.
- **AI thinks a little before it judges your words** (the lowest setting), on OpenRouter and Anthropic. Fewer wrong calls, for a small cost.
- README: what Alt+K sends.

## 0.13.29 (9 Dec 2026)

- **Another real meaning of a word, used right, is Right.** When AI marks a word Almost only because you used a different real meaning ("a cardinal sin", for cardinal saved as a number), and names no mistake, it now shows as Right.

## 0.13.28 (9 Dec 2026)

- **A paragraph you checked before no longer opens a page of its own.** Put the cursor in it and its results go on the rows of your normal list, closed. The label says Right, Almost or Wrong. Click a row to read why. Words not in your list join it. Nothing is graded again.

## 0.13.27 (9 Dec 2026)

- **Alt+K is stricter about how a word sits in the sentence.** AI now reads the sentence with the meaning in place of the word. "Criticize them with raiment" means "criticize them with clothing", so it is Almost: you criticize people *for* their raiment.
- A word marked Right whose reason says the use is awkward, odd or a stretch now shows as Almost.

## 0.13.26 (9 Dec 2026)

- **New command: Explain the word under the mouse.** Point at a word in a note, or at a word row in the side bar, and press its hotkey (set one in Settings → Hotkeys). A pop-up shows your saved meaning, the whole dictionary entry (each word type, its meanings, examples, synonyms, where it comes from) and, with AI on, a deeper note: the feel of the word, how it is used, its roots, and if it fits your sentence. Press the hotkey again, or Esc, to close it.

## 0.13.25 (9 Dec 2026)

- **Alt+K checks every word under the heading, not only the first 12.** A part with more words is sent to AI in groups of 12. Each group gets only the paragraphs its words are in.

## 0.13.24 (9 Dec 2026)

- **Alt+K checks your words in everything under the heading**, not only the paragraph the cursor is in. So in a `## Vocab` part, every saved word you used gets checked and colored at once.
- New setting **What Alt+K checks** (Settings → AI check): Everything under the heading (default), or Only this paragraph.

## 0.13.23 (9 Dec 2026)

- The filter and sort menu opens under its button, also when you open it with `Enter`. Before, it opened at the other side of the screen.
- In the menu (and the right-click menu on a row), `j` and `k` move down and up, like the arrow keys. `Enter` picks.

## 0.13.22 (9 Dec 2026)

- **What you used goes to the top of the list.** A row you answer, check with Alt+K, or use as a word moves to the top, newest first. The rest stay in due order. (With the sort set to Due.)

## 0.13.21 (9 Dec 2026)

- **Alt+K checks everything under the heading**, not only the paragraph the cursor is in. Yellow and red marks can go on any paragraph under it. The check stays open while you are under that heading, and closes under another one.
- A heading with a part's name in it works: `## Heart Chambers` checks the part "Chambers". Your own notes come before the example note.

## 0.13.20 (9 Dec 2026)

- **Alt+K checks a topic only under its heading.** Write under a heading with the part's name (`## Chambers`) or the note's name (`## Circulatory System`). A sentence that only uses a word from a topic, like "atrium" in a word practice, is no longer checked as that topic. Only your words are checked.
- A saved topic check from before, under a heading that does not name the topic, is taken away.

## 0.13.19 (9 Dec 2026)

- The emoji picker now works with keys. In the search box, Down arrow or `Enter` goes into the grid. In the grid, the arrow keys or `h`, `j`, `k`, `l` move, and `Enter` picks the emoji. `k` on the top row goes back to the search box. `j` on the bottom row goes to the button.

## 0.13.18 (9 Dec 2026)

- Templates can open the emoji picker: `app.plugins.plugins["spaced-writing"].openEmojiPicker(tp.config.target_file)` in a Templater script. A note still named "Untitled" starts with an empty search.

## 0.13.17 (9 Dec 2026)

- A topic note with a `last` property gets today's date in it each time you answer one of its parts. So you can sort and find notes by when you last wrote about them.

## 0.13.16 (9 Dec 2026)

- **Emoji for a topic.** New topic note now shows emoji that fit the name. Click one, and the note gets it as its `emoji` property. The list shows it in place of the initials.
- When AI is set up, AI picks emoji first. The full emoji list (from Emojibase) and words like the name (from Datamuse) give more to pick from. A search box finds others, like "math".
- New command: **Pick an emoji for this note**, for notes you already have. Click the emoji again to take it off.
- Setting **Find emoji online** (Settings → Writing → Look). Off: a short built-in list.

## 0.13.15 (9 Dec 2026)

- **A card can be its own note.** A note with `categories: [[Cards]]` (or the tag #card) is a card note. Write one card in it: `Front :: Back`, `Front ::: Back` for both ways, a cloze, or a > quote. Its properties (dateCreated, last, tags, topic) help you find it later, in search or a Base. Cards.md still works too.
- Card notes go to the Obsi apps through Spaced Writing's own file, cards-<device>.json. The apps need an update to read it.
- Text inside `%% … %%` is never read as a card, also over many lines.

## 0.13.14 (9 Dec 2026)

- **Write only about one tag.** The filter button at the top of the side bar lists the tags on your topic notes, with how many topics each has. Pick one, like #bio, and the list shows only topics from notes with that tag. Pick **Any tag** to see all again.
- **Shorter names in the list.** A part's row shows the note's initials: "CS: Chambers", not "Circulatory System: Chambers". Change it in **Settings → Writing → Look → Note name in the list**: Initials, Hide (only "Chambers") or Full. A note with an emoji property (emoji: 🫀) shows that emoji in place of initials. Point at a row to read the full name.

## 0.13.13 (8 Dec 2026)

- **Short topic names.** A topic is named by the note's one `#` heading ("Circulatory System: Chambers"), not its file name. With no such heading, the file name is made plain: "2026-12-08_school_Heart_v1" is "Heart". Point at a long name to read all of it. Your progress is kept.
- **Smaller parts are their own topics.** A part with two or more smaller headings that hold text (### under ##) splits again. Each smaller heading is a topic, and the part keeps only the text above them. So "Structures of the heart" no longer holds Chambers, Blood flow and Valves too.

## 0.13.12 (8 Dec 2026)

- **Excalidraw drawings work like pictures.** A drawing in a topic note (![[Heart.excalidraw]]) shows in the side bar, and under AI's answer. Its row gets the picture icon. Click it to open the drawing in Excalidraw, in a pop-out window. The Excalidraw plugin must be on. Drawings are not sent to the phone apps.

## 0.13.11 (8 Dec 2026)

- **A check from before drops down in your list.** Alt+K on a paragraph you checked, and not changed, opens that topic's row in your list with AI's answer. There is no separate page now. AI is not asked again. A row already graded says how it was graded, with no buttons.

## 0.13.10 (8 Dec 2026)

- **A topic check no longer opens by itself.** Clicking into a paragraph you checked does nothing now. Press Alt+K there to see its check again. When the paragraph is not changed, AI is not asked again. When you changed it, AI checks it again.

## 0.13.9 (8 Dec 2026)

- **A checked paragraph opens and closes by itself.** Click into a paragraph you checked with Alt+K, and its check opens in the side bar. Move to a blank line or another paragraph, and it closes. This works again after you press OK, too.
- The topic Alt+K opens closes when you leave the paragraph. AI's pick stays.

## 0.13.8 (8 Dec 2026)

- **Go back to a paragraph to see its check again.** After Alt+K checks your writing about a topic, the check is kept with that paragraph. Put your cursor back in it, and the side bar shows "This paragraph, checked today": the topic, AI's answer and the pictures. Press Alt+K there and you get the same. AI is not asked again, and nothing is graded twice. The arrow at the top goes back to your list.

## 0.13.7 (8 Dec 2026)

- **AI picks Right or Wrong for you.** When AI has checked your writing, its pick is given for you. The topic stays open, so you can read why. Click **Change to Right** (or Wrong) if you do not agree, or **OK** to close it. Turn it off in **Settings → AI check → Let AI pick Right or Wrong**.

## 0.13.6 (8 Dec 2026)

- **Pictures in your notes show well.** When you check a topic, its pictures show in the side bar, as wide as the side bar, with round corners.
- **Pictures go under the AI answer.** After AI checks your writing, the topic's pictures show at the bottom of its answer, so you see them next to what it said.
- **Click a picture to see it big.** It opens in Obsidian's own pop-out window. On a phone it opens in a new tab.
- **The side bar shows which topics have pictures.** A small picture icon is before the name. Point at it to see how many.
- A note that starts with a picture now splits by heading too, when it has parts. Each part shows its own pictures.

## 0.13.5 (8 Dec 2026)

- **Alt+K checks your writing about a topic too.** Put the cursor in a paragraph and press Alt+K (Check my words). It finds the topic in your list that the paragraph is about, from the heading above it or from the words you used. That topic opens in the side bar with your paragraph as your answer, and AI checks it. Saved words in the paragraph are checked as before.
- **Wrong parts go red, half-right parts go yellow.** After AI checks your writing about a topic, the wrong parts of your paragraph get a red highlight and the partly right parts a yellow one. This uses **Settings → Words → Check my words → Color them in my note**.
- **The example note has a cap icon.** Its rows in the side bar show a small cap icon, and say they are about the heart ("Heart: Chambers").

## 0.13.4 (8 Dec 2026)

- **You do not need a heading to be checked.** When you click a topic in the side bar, it looks for what you wrote in the note you last wrote in: under a heading with the topic's name, or only the part's name ("Valves"). With no such heading, it takes the whole note when the note has no headings, or else the paragraph your cursor is in.
- Check my words says how to check a topic when no saved word is in the paragraph.

## 0.13.3 (8 Dec 2026)

- **The plus button makes a new topic note.** It asks for a name and says which template it uses. Nothing is made until you click Create. The note is made from your template, gets your tag, and opens. With Templater on, Templater runs the template.
- **Pick the template** in **Settings → Topics → New topic notes**. Make a Templater template in Getting started fills it in for you.
- To add a note or folder you already have, click **Use a note I have…** in the same box.

## 0.13.2 (8 Dec 2026)

- **Getting started is one row now.** The four steps and the example note moved into **Settings → Getting started**, so the top of Settings is short again. Start writing stays at the top.
- **Make a Templater template.** A new button in Getting started makes "Spaced Writing topic.md" in your templates folder. A note made from it gets your tag, and three empty headings for its parts when Each heading is its own topic is on. An old one is opened, not changed.
- Notes in your templates folder are never topics, so the template itself does not show in your list.

## 0.13.1 (8 Dec 2026)

- **Make an example note.** A new button in the Settings guide makes "Spaced Writing example.md": a short note about the heart with your tag, split into parts when Each heading is its own topic is on. A box at the top says how it works. Delete it any time. When the note is already there, the button opens it and changes nothing.

## 0.13.0 (8 Dec 2026)

- **A short guide at the top of Settings.** Four steps: pick what to learn, start writing, write what you remember, check it. Step 2 starts writing when you click it.
- **Settings are grouped.** Six pages: **Topics** (tags, folders, parts, what shows in the list), **Writing** (how the list works, how much, text size, and the Guided pages), **Words** (your words and Check my words), **AI check**, **Obsi apps**, and **Reminders and keys**. "Topics a session" shows only for A few at a time.

## 0.12.3 (8 Dec 2026)

- **Fuzzy on the phone comes first here.** The phone apps now have a quick look for your topics: Got it or Fuzzy. It never changes your writing schedule. When you tap Fuzzy, the topic goes to the top of your next writing list here, until you check it here. A Fuzzy you take back on the phone does not count. (This replaces the 0.12.1 change for a Wrong on the phone.)

## 0.12.2 (8 Dec 2026)

- **Pictures reach the phone from any folder.** Each picture is now sent with its full place in the vault (like "Attachments/heart.png"), found the same way Obsidian finds it. A link to a picture that is not there is left out.

## 0.12.1 (8 Dec 2026)

- **Wrong on the phone comes first here.** When you get a topic wrong in Review in an Obsi app, it goes to the top of your next writing list, until you write about it here again.
- **Your pictures go to the phone.** A topic now tells the apps which pictures its note (or its heading's part) shows, so Review on the phone can show them.

## 0.12.0 (8 Dec 2026)

- **No more flashcards on the desktop.** Cards and clozes no longer show in the side bar, and the New card form, its button, its ribbon icon and the Add a card command are gone. Review your cards in the Obsi apps on your phone. Your cards are not deleted. This plugin is now only for writing.
- Right-click up to 3 selected words and choose **Add as a word**.
- **A heading with nothing under it is not a topic yet.** It becomes one when you write under it.
- **AI checks the right question.** In Simple, no question shows, so AI now checks your writing as "explain it in your own words", not as a question you never saw.

## 0.11.0 (8 Dec 2026)

- **Learn a big topic one part at a time.** A topic note with two or more headings now gives one topic for each heading. A note "Heart" with the headings Chambers, Valves and Blood flow gives three: "Heart: Chambers", "Heart: Valves" and "Heart: Blood flow". Each comes back on its own schedule, and AI checks what you wrote against that heading's part of the note only. Turn it off in **Settings → Topics → Each heading is its own topic**.
- A note with one heading, or none, is one topic, as before. A heading topic starts new: the old schedule of the whole note is not used.

## 0.10.21 (8 Dec 2026)

- **Check my words: a spelling mistake alone is never Wrong.** When AI's fixed sentence is your own sentence with only the spelling changed (and perhaps a small word like "so" added), the result is Right, and it says only the spelling was off.

## 0.10.20 (8 Dec 2026)

- **Check my words: a right use is Right, not Almost.** When AI's reason finds no mistake, the result is Right. Another form of the word used right ("he looks emaciated" for "emaciation") is Right.

## 0.10.19 (8 Dec 2026)

- **Check my words: the Fixed sentence always uses your word.** When your word cannot be used right in that sentence, Fixed is left out, and Or use gives a word that fits.
- An example with another form of the word ("macerate" for "macerated") is no longer dropped.

## 0.10.18 (8 Dec 2026)

- **Check my words finds a misspelled form of a word.** "inscrutible" counts for the saved word "inscrutability": a spelling mistake in any form of the word is found, not only in the saved form.

## 0.10.17 (8 Dec 2026)

- **Check my words finds more forms of a word.** "inscrutable" counts for the saved word "inscrutability", and "emaciated" for "emaciation". The same for -able, -ably and -ability, and -ation and -ate.
- **AI no longer calls a word missing when it is there.** AI is told where each word is. If it still says a word is not used, that word gets no result, not a wrong one.

## 0.10.16 (8 Dec 2026)

- **Go back to a paragraph you checked**, and its Check my words results show in the side bar again. There is no new AI call. They show on a page of their own, so the list you work on stays as it is. Click the back arrow, or go to a paragraph you did not check, to see your list again.
- A paragraph checked before is not sent to AI again by itself. Check my words (the command) still asks AI again.
- **Delete saved word checks** in Settings → Spaced Writing → AI check. The results are small: about 1 KB a paragraph. The newest 2000 paragraphs are kept. If they ever use more than 1 MB, a notice tells you, once a week at most.
- **Check my words** accepts a figure of speech, like "the atrium of your mind", when it keeps the real meaning of the word.

## 0.10.15 (8 Dec 2026)

- **Fixed:** opening or closing a word in the side bar no longer jumps the list back to the top. You stay where you were, with the mouse and with keys.

## 0.10.14 (8 Dec 2026)

- **Open all answered**: a new button at the top of the side bar opens every word you answered, to show its AI result. Click it again (Close all) to close them.
- **Fixed:** the text in an open box no longer slides to the left edge when you scroll the side bar with keys (like j and k). The space on the left and the right of the box is now the same.

## 0.10.13 (7 Dec 2026)

- **Text size** in Settings: Small, Medium or Large, for the side bar list and what opens under a row. Medium, the new default, makes the text under a row a little bigger than before. Small is the size it was.

## 0.10.12 (7 Dec 2026)

- **The side bar looks like Obsidian's own.** Each row has an arrow, like a folder or a file in Search. A closed row is one line: the word, and on the right its kind, or Right, Almost or Wrong in color. Open it and everything under it sits in one quiet box, like the matches under a file in Search: the AI result, the card, then small Right and Wrong buttons.
- A word you already answered, with an AI result, opens to show the result only. Your answer stays.

## 0.10.11 (7 Dec 2026)

- **Check my words**: no color fade behind the result. The colored Right, Almost or Wrong label is enough.

## 0.10.10 (7 Dec 2026)

- **Check my words**: the words you used go to the top of the side bar, together. Words you did not use come after them.
- **An open word looks cleaner.** The card, the AI result and the Right and Wrong buttons all line up under the word, with no bars at the side. The word type line is grey, not your theme's italic color.

## 0.10.9 (7 Dec 2026)

- **Check my words looks tidier.** The result lines up with the word above it, and its color is lighter. When the word is open, the result has the same line and indent as the card under it, in green, yellow or red.
- The why is at most two short sentences, and is never cut in a word.
- **Spelling** only shows a real spelling of your word. Before, AI could put "right" there.

## 0.10.8 (7 Dec 2026)

- **Check my words looks calmer.** The label on the right of the word says Right, Almost or Wrong, in its color. Under it, in small text on a light fade of that color: why, then Spelling, Fixed, Or use and Example. No more bar, icon and big heading. The close button shows when you point at the row.
- **AI on OpenRouter**: models that think first by default, like Claude Haiku 5.5, now answer. AI is asked not to think, since this job is small. A model that must think gets a little thinking and more room.

## 0.10.7 (7 Dec 2026)

- **Check my words**: a word used right with another of its meanings now counts as right. "atrium" as a hall in a building is right, even when you saved it for the heart. The side bar says it is another meaning, and gives the one you are learning.

## 0.10.6 (7 Dec 2026)

- **Check my words**: another form of your word that fits the sentence now counts as right. Before, AI could ask for "He was educably" when you wrote the right "He was educable". AI also reads its own fix and example again, and does not give a fix that is worse than what you wrote.

## 0.10.5 (7 Dec 2026)

- A meaning like "In a pedagogical manner, like a pedagogue." now gets the meaning of the word it points to, the same as "In a pedagogical manner." does. Before, the part after the comma stopped it.

## 0.10.4 (7 Dec 2026)

- **Check my words: color them in my note** now uses Obsidian's own colored highlights: `==🟢word==`, `==🟡word==`, `==🔴word==`. No more `<mark>` tags. A word colored the old way gets the new syntax the next time it is checked. Your own highlights are never changed.

## 0.10.3 (7 Dec 2026)

- **Check my words: almost right.** A word with the right idea but the wrong use (like "capitulate my point": capitulate takes no object) is now yellow, not red. It counts as Hard. The note gets a yellow highlight when coloring is on.
- **Check my words explains more**: the exact mistake, your own sentence fixed, and a word that fits what you meant.
- **Start a new list**: a new command and a button at the top of the side bar. It makes a fresh list now. Words you just used wrong or almost right go first.

## 0.10.2 (7 Dec 2026)

- **Check my words: color them in my note** (off): after a check, each word gets a green highlight when it is right and a red one when it is wrong, in the Highlightr colors. A new check changes the color. Turn it on in **Settings → AI**.
- **Suggest my words**: the box is dark in a dark theme now. Before, it could show light grey text on white.
- **Suggest my words**: it does not show your word in another form any more. "arithmetic" does not show "arithmetical".

## 0.10.1 (7 Dec 2026)

- **Check my words**: the example under a word now always uses that word. Before, a word used wrong could get your own sentence back without the word in it. AI is now told to use the word, and an example without it is not shown. The dictionary example shows instead, when there is one.

## 0.10.0 (7 Dec 2026)

**Learn words by writing with them.**

- **My words**: every saved word in one place. See how many are new, learning and known, how many you checked today, and your days in a row. Search them, open one to see more, change its meaning, or delete it. Open it with the book button in the side bar, the command **Open my words**, or **Settings → Words**.
- **I know it**: right-click a word or card in the side bar, or use My words. It stops coming up. A word is marked Known in the Obsi apps too. **Learn it again** brings it back.
- **Suggest my words**: while you write, a small box under a word shows your saved words that could go there. "teaching" shows "didactic". **Tab** puts it in. Enter and every other key work as before. Turn it off in **Settings → Words**.
- **Word details**: an open word shows its type, how to say it, an example and synonyms. They are looked up once and kept, so they show offline too. Turn it off in **Settings → Words**.
- **Check my words: mark right ones** (on): a word used right counts as right. Writing with the word is the practice.
- **Check my words by itself** (off): when you finish a paragraph with a saved word in it, AI checks it. A notice shows only when a word is used wrong.
- Check my words finds more forms of a word: "carried" for "carry", "stopped" for "stop".

## 0.9.4 (7 Dec 2026)

**No waiting.**

- The time after an answer ("Wrong · 1m", "in 10m") is only advice. Click an answered row to do it again at once.
- Anything due later today counts as due now. A card you got wrong is in the next list at once, at the top with the others that are due.
- Check my words marks a word wrong again, also when you answered it a moment ago.

## 0.9.3 (7 Dec 2026)

**Check my words with AI.**

- New command **Check my words with AI** (suggested key **Alt+K**). Put the cursor in a paragraph you wrote and press it. Or select some text first.
- It finds your saved words in the paragraph, also when you spelled them wrong or used another form ("didactically" for "didactic"). The words in the side bar come first.
- Each word you used opens under its row in the side bar: used right or wrong, why, the right spelling, and a sentence that uses it the right way.
- New setting under AI: **Check my words: mark wrong ones**. Then a word used wrong is graded Wrong, here and in the apps.
- It needs AI turned on in Settings.

## 0.9.2 (7 Dec 2026)

**Better meanings for words like "didactically".**

- Some meanings only point to another word, like "In a didactic manner." Now you also see that word's meaning: "In a didactic way: instructive or intended to teach…". The apps show the same.
- It needs the internet once a word. Offline, you see the saved meaning. The saved meaning does not change.

## 0.9.1 (7 Dec 2026)

**Pictures on cards, Delete, and a cloze command.**

- When you open a card in the side bar, you now see only the back. Before, the front showed again.
- Right-click a card, cloze, quote or word, and pick **Delete**. A card goes out of `Cards.md`. A word goes out of the apps too. The notice has **Undo**.
- Pictures: in New card, paste a picture (Ctrl+V), drop one in a box, or click the picture button. It is saved where Obsidian keeps attachments, and the card shows it.
- New command **Hide as cloze** (suggested key **Ctrl+Shift+C**). It works in any note, also with Vim: pick a part of a line, and it becomes `{{c1::…}}`.

## 0.9.0 (6 Dec 2026)

**Cloze and two-way cards, a filter for every kind, and new cards show at once.**

- New card has a **Cloze** tab. Write a sentence, pick a part, and click **Hide the part you picked** (or press **Ctrl+Shift+C**, the same key as in Anki). It saves `{{c1::Paris}} is the capital of France.` You see the sentence with a gap, then the answer. Hide two parts as c1 and c2 to get two questions.
- Card has a box: **Also ask back to front**. It saves `Front ::: Back`, the same as the Spaced Repetition plugin. You get asked both ways.
- The **Filter** menu lists every kind you have, with how many: Ideas, Pictures, Words, Cards, Clozes, Quotes, Highlights. Pick one, and the list shows only that kind.
- Fixed: a card, quote or word you add now joins the list at once. Before, it showed only in the next list.

## 0.8.0 (6 Dec 2026)

**Looks like the rest of Obsidian, and works from the keyboard.**

- The side bar now uses Obsidian's own parts: small icon buttons at the top (Start, New card, Add a note or folder, Filter), and rows like the file list.
- No pop-out window. **New card** opens a small form at the top of the side bar: Card or Quote, two boxes, and Add. It stays open for the next one.
- New command **Add a word** (suggested key **Alt+D**): a prompt like the Quick switcher. Type a word, even with a typo. Your saved words show first, then dictionary words with their meaning. Press Enter to save.
- Keys: **Alt+N** opens the New card form with the cursor in it. **Tab** goes to the next box. **Ctrl+Enter** adds the card. **Esc** takes you back to your note, with the cursor where it was.
- After the update, a notice offers to set the new keys. Click **Set keys** once.

## 0.7.0 (6 Dec 2026)

**Easy to find: Add a card is one click away.**

- A **+** button at the top of the side bar opens **Add a card**. There is also an **Add a card** icon in the left ribbon.
- Select text in a note, right-click, and pick **Add as a card**. A few words come in as a Word. Longer text comes in as a Quote, with the note's name as where it is from.
- The window shows the three kinds as buttons (Word, Card, Quote), with one line that says what each is.
- After you add one, a line in the window says where it went. The window stays open for the next one.

## 0.6.0 (6 Dec 2026)

**Add a card from your computer.**

- New command **Add a card** (suggested key **Alt+N**). One small window for a Word, a Card or a Quote. It stays open, so you can add many in a row.
- Word: suggestions show as you type. Your saved words come first, then spelling suggestions, so a typo still finds the word ("ephemral" finds "ephemeral"). Pick one to see its meaning. Change the meaning if you want, then Add.
- The word goes into your words for every Obsi app. A card ("Front :: Back") or a quote goes into `Obsi/Cards.md`, which the apps read too.
- Spelling suggestions and meanings come from Datamuse (datamuse.com). Only the word you type is sent, and only in this window.

## 0.5.0 (6 Dec 2026)

**The same schedule as the Obsi apps, highlights, and one menu for the list.**

- The scheduler is now the same as in the Obsi apps (FSRS-6). A thing gets the same next date here and on your phone.
- A new thing comes back in 1 or 10 minutes, in the same list. One more Right and it goes to days.
- The Wanted recall and Longest gap settings are gone. Your progress is kept and moved to the new schedule.
- Your topic notes go to the Obsi apps, so you can review them on your phone. Topics you review on the phone count here too.
- Highlights you pick to memorize in an app come into the list as **Highlight**. Your answer goes back to the app.
- New **Settings → What it shows**: one toggle each for Ideas, Pictures, Words, Cards, Quotes and Highlights.
- The pills at the top of the list are gone. One small button opens a menu: show one kind, sort by due date, name, kind or last answered, reverse the order, or hide the ones you answered.

## 0.4.0 (6 Dec 2026)

**See everything, not only a few.**

- New setting **Show**: A few at a time, Everything due, or Everything. With Everything, the ones due now are at the top and the rest are under them, with when they are due.
- Pills at the top of the list show one kind only: Ideas, Pictures, Words, Cards or Quotes. They show when the list has more than one kind.

## 0.3.0 (6 Dec 2026)

**Shares reviews with the Obsi apps, and tags show as pills.**

- A word you check here now counts as reviewed in your Obsi apps too. A word you review in an app does not come up here too soon.
- Spaced Writing writes only its own file in each app's Sync folder. The apps read it like a file from another device. The apps' own files never change.
- Choose in **Settings → Obsi apps → Share reviews with the apps**: Both ways, Read only, or Off.
- More than one tag: notes with any of them count. Tags and folders show as pills in **Settings → Topics**, and the box suggests tags and folders you already have as you type.

## 0.2.2 (6 Dec 2026)

**Easy to add things to write about.**

- New **Add a note or folder…** button in the side bar. Search, pick, done.
- Add a whole folder: every note in it is something to write about. See them in **Settings → Topics → Folders**.
- Right-click a note: **Write about this later**. Right-click a folder: **Write about the notes in this folder**.
- Excalidraw drawings never count.

## 0.2.1 (6 Dec 2026)

**A heading for the next one.**

- New command: **Add a heading for the next one**. It puts the next name from the side bar into your note as a heading, with the cursor under it. Suggested key: Alt+H.
- A picture gets the heading "Picture", so its name stays hidden.
- The AI check reads what you wrote under that heading.

## 0.2.0 (6 Dec 2026)

**Simpler: a list in the side bar, and you write in your own note.**

- The side bar now shows a plain list of ideas, words and pictures. Write about them in any note, with your own headings.
- Click one to see what the note really says. Then click **Right** or **Wrong**. No more four grades.
- A note that starts with a picture shows only the picture, until you check it.
- Suggested keys: Alt+W to start, Alt+C to check. Keys 1 and 2 are wrong and right.
- The old way, with a new question each time, is still there: **Settings → How it works → Guided**. Now the question goes into your note, not into a box.

## 0.1.1 (6 Dec 2026)

**Shorter sessions.**

- A session now adds 1 word, card or quote from the Obsi apps, not 2. With 3 topics, a session is about 5 minutes.
- Change it in **Settings → Obsi apps → A session**.

## 0.1.0 (6 Dec 2026)

**First version.**

- Tag a note `#write` to make it a topic. Start a writing session from the pen icon or the command palette.
- Each review asks about a topic in a new way: explain it, give a real example, use it, explain it to a child, connect it to another topic, and more. You learn the idea, not one card.
- After you write, the note shows under your answer so you can see what you missed. Then grade yourself: Again, Hard, Good or Easy.
- A real scheduler (FSRS) decides when each topic comes back.
- Answers are saved where you choose: one note a day, one note a topic, or not at all. Your topic notes never change.
- Words, cards and quotes from the Obsi apps come into sessions too, when you have them. Settings shows the Obsi apps page only then.
- Optional AI check: a suggested grade, what you got right and what you missed. Off until you set it up. It sends only a short part of the note and your answer, and never sends the same answer twice.
