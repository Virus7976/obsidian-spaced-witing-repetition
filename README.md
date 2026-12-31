<p align="center">
  <a href="https://github.com/Virus7976/obsidian-spaced-witing-repetition/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/Virus7976/obsidian-spaced-witing-repetition?style=for-the-badge&label=release&color=7C4DFF&labelColor=000000"></a>
  <a href="https://community.obsidian.md/plugins/spaced-writing"><img alt="Downloads" src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&query=%24%5B%22spaced-writing%22%5D.downloads&label=downloads&style=for-the-badge&color=7C4DFF&labelColor=000000"></a>
  <img alt="Obsidian 1.13.2 or newer" src="https://img.shields.io/badge/Obsidian-1.13.2%2B-7C4DFF?style=for-the-badge&labelColor=000000">
  <a href="LICENSE"><img alt="Licence MIT" src="https://img.shields.io/badge/licence-MIT-7C4DFF?style=for-the-badge&labelColor=000000"></a>
</p>

<p align="center"><img src="docs/ecosystem/icons/spaced-writing-large.png" width="112" alt="Spaced Writing icon"></p>

<h1 align="center">Spaced Writing</h1>

<p align="center">
  <b>Spaced repetition by writing.</b><br>
  A few ideas, words and pictures show in the side bar. You write about them in your own note. Then you check what the note really says, and say if you had it right.
</p>

<p align="center">
  <a href="https://community.obsidian.md/plugins/spaced-writing"><b>Get it in Obsidian</b></a>
</p>

<!-- obsi-family:start -->
<p align="center">
  <a href="https://github.com/Virus7976/obsidian-web-clipper-YouTube-android-Private"><img src="docs/ecosystem/icons/obsitube.png" width="30" alt="ObsiTube"></a>
  <a href="https://github.com/Virus7976/obsiread"><img src="docs/ecosystem/icons/obsiread.png" width="30" alt="ObsiRead"></a>
  <a href="https://github.com/Virus7976/Obsi-Learn"><img src="docs/ecosystem/icons/obsilearn.png" width="30" alt="ObsiLearn"></a>
  <a href="https://github.com/Virus7976/Obsitime"><img src="docs/ecosystem/icons/obsitime.png" width="30" alt="ObsiTime"></a>
  &nbsp;&middot;&nbsp;
  <a href="https://community.obsidian.md/plugins/hours"><img src="docs/ecosystem/icons/hours.png" width="30" alt="Hours"></a>
  <a href="https://community.obsidian.md/plugins/clips"><img src="docs/ecosystem/icons/clips.png" width="30" alt="Clips"></a>
  <a href="https://community.obsidian.md/plugins/reel"><img src="docs/ecosystem/icons/reel.png" width="30" alt="Reel"></a>
  <a href="https://community.obsidian.md/plugins/spaced-writing"><img src="docs/ecosystem/icons/spaced-writing.png" width="30" alt="Spaced Writing"></a>
  <br><sub>Part of the <a href="#part-of-the-obsi-family">Obsi family</a>: four Android apps and four Obsidian plugins that share one vault.</sub>
</p>
<!-- obsi-family:end -->

Writing about an idea in your own words teaches the idea, not one card.

![The side bar lists a few things to write about](docs/media/list.png)

## How to use it

1. Click the plus button in the side bar to make a new topic note from your template (pick it in **Settings → Topics → New topic notes**). Or click **Add a note or folder…** in the side bar and pick one. Or right-click a note or folder and choose **Write about this later**. (A note with the tag `#write` counts too. Add more tags in **Settings → Topics**.)
2. Click the pen icon, or run **Start writing**. The side bar lists a few things.
3. Write about them in any note, with your own headings. Or run **Add a heading for the next one** (Alt+H): it puts the next name in as a heading.
4. Click one in the side bar. It shows what the note really says.
5. Click **Right** or **Wrong** (keys 2 and 1). It comes back when you are about to forget it.

![Click one to check it](docs/media/check.png)

## What shows in the list

- **Idea**: a note with the tag. Its name shows.
- **One part of an idea**: a note with two or more headings gives one topic for each heading, like "Heart: Valves". You write about one part at a time, and AI checks it against that part only. Turn it off in **Settings → Topics → Each heading is its own topic**.
- **Picture**: a note that starts with a picture. Only the picture shows, until you check it.
- **Word**, **Quote**, **Highlight**: from the Obsi apps, if you use them.

Flashcards do not show here. Review them in the Obsi apps on your phone. This plugin is for writing.

Turn each kind on or off in **Settings → Topics → What shows in the list**.

## The side bar

It works like Obsidian's File explorer:

- **Keys**: Up and Down move between rows, Home and End go to the first and last. Right or Enter opens a row, Left or Enter closes it. Escape closes the open row; a second Escape goes back to your note. After you check one, key 1 is Wrong and key 2 is Right.
- **Right-click a row** (or long-press it on a phone) for its actions: check or close, Right and Wrong, open the note in a new tab, insert a heading that links to it, and for words **I know it** and **Delete**.
- **The topic under your cursor goes on top**, then the saved words you used in that section, in the order you wrote them. Turn this off in the menu's **Sort** list.
- **A word card** shows its meaning, how to say it, close words and the sentence where you met it. If the word has a word note, the card uses it: the meaning that fits your sentence, and the close words from the note. **Word note** links to it: click to open, Ctrl-click for a new tab, Ctrl + hover for a preview.

### Write about a film

If you use the **Reel** plugin, each new list starts with one film or series you watched and a question about it. **Write about it** puts a heading that links to the film into your note. Write there with a few words from your list: you practice the words and remember the film. Your text then shows on the film's page in Reel.

The question can be about a quote (“What does this quote mean to you?”), about something you wrote in a review, or about the film. Quotes are only lines you saved: your ObsiTube highlights, and lines you wrote down in your Reel reviews. The three icons give another question, another film, or a list to **choose a film** from, with the one you watched last on top.

Turn it off in **Settings → Writing → Order → Write about a film**.

## How much it shows

**Settings → Writing → Show**:

- **A few at a time** (the default): the sizes in **Topics** and **Obsi apps**. About 5 minutes.
- **Everything due**: every idea and word that is due or new.
- **Everything**: all of them. The ones due now are at the top.

The small button at the top of the list opens a menu. Show one kind only, sort by due date, name, kind or last answered, reverse the order, or hide the ones you answered. Your choice is kept.

![The filter and sort menu](docs/media/menu.png)

## Two ways to use it

**Settings → Writing → How it works**:

- **Simple** (the default): the plain list above.
- **Guided**: a different question for each one ("Give a real example", "Explain it to a 10-year-old", …), put into your note for you. You write under it. Turn questions on or off, or add your own, in **Settings → Writing → Prompts**.

## Commands

| Command | What it does |
| --- | --- |
| Start writing | Due ones first, then new ones. |
| Add a heading for the next one | Puts the next name into your note as a heading. A picture gets "Picture". |
| Choose a film to write about | Search your films and pick one. It goes to the top of the list. |
| Write about the film in the list | Puts a heading that links to the film into your note, or goes to it when it is there. |
| Another question about the film | A new question about the film in the list. |
| Another film to write about | A different film at the top of the list. |
| Check what I wrote | Opens the next one to check. |
| Write about this note | Only the open note, due or not. |
| Add or remove this note as a topic | Adds or removes the tag in the note's properties. |
| Add a word | A prompt like the Quick switcher. Type a word, even with a typo, and press Enter. |
| New topic note | The plus button in the side bar: a new note from your template, with the tag. |
| Add a note or folder to write about | Pick a note or folder you have. A note gets the tag; a folder is added in Settings. |
| Start a new list | A fresh list in the side bar now, even when one is up. Words that Check my words found used wrong or almost right go first, then what is due, then new ones. Also the list button at the top of the side bar. |
| Open all answered (button) | The double arrow at the top of the side bar opens every word you answered, to show its AI result. Click it again to close them all. |
| Go back to a checked paragraph | Put the cursor in a paragraph you checked with Check my words. Its results show in the side bar again, with no new AI call, on a page of their own. The back arrow goes to your list. Settings → Words → Delete saved word checks deletes them. |
| Open my words | Every saved word, with your progress: new, learning, known, checked today, days in a row. Search, change a meaning, **I know it**, or delete. Also the book button in the side bar. It opens on the list: **/** goes to the search, **Escape** comes back, **x** deletes the word you are on. |

In a note, right-click a word and choose **Explain this word** (this works on a phone too), or up to 3 selected words and choose **Add as a word**.

Suggested keys: **Alt+W** to start, **Alt+H** for a heading, **Alt+C** to check and **Alt+D** to add a word. The first time, the plugin asks if you want them. Change them in **Settings → Hotkeys**.

## Scheduling

Spaced Writing uses FSRS-6 (Free Spaced Repetition Scheduler), with the same rules as the Obsi apps. So a thing gets the same next date here and on your phone.

- A new thing comes back after 1 minute (Wrong) or 10 minutes (Right), in the same list. One more Right and it goes to days.
- After that, Right brings it back later each time. Wrong brings it back in 10 minutes, then it starts to grow again.

## Obsi apps

If you use ObsiRead, ObsiTube, ObsiLearn or Obsi Bible, the words you saved in them come into the list too. Quotes from `Obsi/Cards.md` come in as well, and highlights you picked to memorize in an app.

Reviews are shared with the apps (**Settings → Obsi apps → Share reviews with the apps**):

- **Both ways** (the default): what you check here counts as reviewed in the apps, and what you review in an app does not come up here too soon. Your topic notes also go to the apps, so you can review them on your phone. Spaced Writing writes only its own files. The apps read them like files from another device. The apps' own files never change.
- **Read only**: Spaced Writing uses the apps' schedule and writes nothing.
- **Off**: each keeps its own schedule.

The files Spaced Writing writes (`sw…` is this device):

| File | What is in it |
| --- | --- |
| `Obsi/Spaced Writing/Sync/topics-sw….json` | Your topic notes: name, the start of the text, and the schedule. |
| `Obsi/<App>/Sync/vocabulary-sw….json` | Words you checked here. |
| `Obsi/<App>/Sync/review-sw….json` | Highlights you checked here. |

Quotes in `Cards.md` keep their own schedule here.

Right-click a quote or word in the side bar to **Delete** it.

### Check my words

With AI on, press **Alt+K** (Check my words with AI) in a paragraph you wrote. Each saved word you used, even spelled wrong, opens under its row in the side bar: right, almost right or wrong, why, your sentence fixed, a word to use instead, and a sentence that uses it the right way. Almost right counts as Hard. **Check my words: mark right ones** (on) grades a word used right as Right. Turn on **Check my words: mark wrong ones** to grade those Wrong by themselves. Turn on **Check my words by itself** to check each paragraph when you finish it (a blank line under it). Turn on **Check my words: color them in my note** to give each checked word a green (right) or red (wrong) highlight in the note, with Obsidian's own colored highlights (`==🟢word==`).

**Explain this word**: point at a word in a note, or at a word row in the side bar, and press the command's hotkey (set one in **Settings → Hotkeys**). With the mouse away from the note, it explains the word at the cursor. A pop-up shows your saved meaning, the whole dictionary entry (each word type, its meanings, examples, synonyms, where it comes from) and, with AI on, a deeper note: the feel of the word, how it is used, its roots, and if it fits your sentence. Press the hotkey again, or Esc, to close it.

**Word notes**: one note for each saved word, in the `Words` folder (Settings → AI check → Word notes). AI writes every real meaning with an example, how to use it, common mistakes, close words, roots and examples. Alt+K uses the note as its reference. Set up a **heavy AI** there (a stronger model, like DeepSeek) to write them; your main AI keeps doing the quick checks. Nothing is made on its own: **Make word notes** first shows which words get a note and how, and you pick. Turn on **Make a note when I add a word** to have a new word get its note. It writes only in the word notes folder, and never changes a note you made or changed.

### Words

- **Suggest my words**: while you write, a small box under a word shows your saved words that could go there ("teaching" shows "didactic"). **Tab** puts it in. Enter and every other key work as before.
- **Word details**: an open word shows its type, how to say it, an example and synonyms.
- **I know it**: right-click a word in the side bar. It stops coming up. **Learn it again** in My words.
- **Delete with x**: on a word, highlight or quote row in the side bar, **x** deletes it. **Undo** is in the notice. A topic note is never deleted from there.

Turn each one on or off in **Settings → Words**.

The **Obsi apps** settings for words and reviews show only when those files are in your vault. Under them, **Part of the Obsi family** lists the other Obsi apps and plugins, each with a link to get it.

<!-- obsi-ecosystem:start -->
## Part of the Obsi family

<p align="center"><img src="docs/ecosystem/banner.png" width="880" alt="Four Android apps and four Obsidian plugins around one Obsidian vault. ObsiTube, ObsiRead, ObsiLearn and ObsiTime write into Obsi/ and your daily notes. Spaced Writing, Reel, Clips and Hours read them. GitSync on Android and Obsidian Git on your computer keep the notes the same."></p>

**Four Android apps and four Obsidian plugins. One vault, in plain markdown.**
Each app writes its notes into its own folder under `Obsi/` in your Obsidian vault. The plugins read them on
your computer. Nothing runs on a server, and every part works on its own.

| | Name | What it does | Get it |
|:-:|---|---|---|
| <img src="docs/ecosystem/icons/obsitube.png" width="40" alt=""> | [**ObsiTube**](https://github.com/Virus7976/obsidian-web-clipper-YouTube-android-Private)<br><sub>Android app</sub> | Watch YouTube and films with the words on screen. Highlight what is said and keep it as a note. | [APK](https://github.com/Virus7976/obsidian-web-clipper-YouTube-android-Private/releases/latest) |
| <img src="docs/ecosystem/icons/obsiread.png" width="40" alt=""> | [**ObsiRead**](https://github.com/Virus7976/obsiread)<br><sub>Android app</sub> | Read web pages, books and PDFs in a clean reader. Highlight them and clip them to your vault. | [APK](https://github.com/Virus7976/obsiread/releases/latest) |
| <img src="docs/ecosystem/icons/obsilearn.png" width="40" alt=""> | [**ObsiLearn**](https://github.com/Virus7976/Obsi-Learn)<br><sub>Android app</sub> | Your video courses from a folder, a NAS, Drive or a feed. Highlight what the teacher says. | [APK](https://github.com/Virus7976/Obsi-Learn/releases/latest) |
| <img src="docs/ecosystem/icons/obsitime.png" width="40" alt=""> | [**ObsiTime**](https://github.com/Virus7976/Obsitime)<br><sub>Android app</sub> | Track your time with one tap, rate how it went, and find it in your daily notes. | [APK](https://github.com/Virus7976/Obsitime/releases/latest) |
| <img src="docs/ecosystem/icons/hours.png" width="40" alt=""> | [**Hours**](https://github.com/Virus7976/Time-tracker-integration-)<br><sub>Obsidian plugin</sub> | The ObsiTime timer inside Obsidian. Start, stop, and read your days back like a diary. | [Plugin](https://community.obsidian.md/plugins/hours) |
| <img src="docs/ecosystem/icons/clips.png" width="40" alt=""> | [**Clips**](https://github.com/Virus7976/Obsi-Clips)<br><sub>Obsidian plugin</sub> | Puts the highlights that fit the note you are writing beside it, and brings back ones you forgot. | [Plugin](https://community.obsidian.md/plugins/clips) |
| <img src="docs/ecosystem/icons/reel.png" width="40" alt=""> | [**Reel**](https://github.com/Virus7976/2026-08-16_obsidian_plugin-movie-tracker_v1)<br><sub>Obsidian plugin</sub> | Tracks films and series. A film you watch in ObsiTube shows in its diary, with your quotes. | [Plugin](https://community.obsidian.md/plugins/reel) |
| <img src="docs/ecosystem/icons/spaced-writing.png" width="40" alt=""> | [**Spaced Writing**](https://github.com/Virus7976/obsidian-spaced-witing-repetition)<br><sub>Obsidian plugin<br><b>you are here</b></sub> | Spaced repetition by writing. The words and quotes you save in the apps come in too. | [Plugin](https://community.obsidian.md/plugins/spaced-writing) |

The four apps are built on one shared library, [obsi-core](https://github.com/Virus7976/obsi-core): one look, one vault setup, one review.

### How they work together

- **Highlight on the phone, use it at the desk.** Save a highlight in ObsiTube, ObsiRead or ObsiLearn. It lands in `Obsi/<App>/`. On your computer, **Clips** shows it beside the note you are writing.
- **Films go to Reel.** Watch a film in ObsiTube and keep a quote. **Reel** logs the day in its diary and shows your quotes on the film's page.
- **Write about a film.** **Spaced Writing** picks a film you watched and asks a question about it. Your text then shows on the film's page in **Reel**.
- **One timer, two screens.** Start a timer in ObsiTime. The entry goes into today's daily note, and **Hours** on your computer shows it running. Stop it on the computer and Hours asks Obsidian Git to push, so the phone has it when you open ObsiTime.
- **The timer peeks in every app.** While ObsiTime runs, ObsiTube, ObsiRead and ObsiLearn show it now and then. Tap it for Stop, Switch or Open ObsiTime.
- **One tap between apps.** Hold the bottom bar to switch apps, or swipe it sideways for the next one. A link shared to the wrong app is passed to the right one.
- **Set up once.** A new app offers "Set up like ObsiRead": the same vault and the same tags, in one tap. Your look, your saved words and your review are shared too.
- **Find and cite, everything at once.** With **Clips** on, its **Find and cite** searches your topics next to your clips and Reel's film quotes. Enter puts in the topic's heading, Shift+Enter a link, Ctrl+Enter opens the note. Gather in Clips can add the topics your note links to or shares a tag with.
- **Words you save, written about later.** A word saved in any app joins one vocabulary. **Spaced Writing** brings it into your list, and a review on either side sets the same next date.

### Sync

It is all plain markdown in your vault, so any sync that moves files works. With git, the apps and plugins
help each other:

- **On Android, [GitSync](https://play.google.com/store/apps/details?id=com.viscouspot.gitsync).** The apps ask GitSync to pull when one opens, and to push about 25 seconds after the last write. Four apps make one request. It turns itself on when the vault is a git repo (Settings › Obsidian › Git).
- **On your computer, [Obsidian Git](https://github.com/Vinzent03/obsidian-git).** Hours pushes a few seconds after you start or stop a timer.

How it avoids merge conflicts: [obsi-core/docs/gitsync.md](https://github.com/Virus7976/obsi-core/blob/main/docs/gitsync.md).
<!-- obsi-ecosystem:end -->

## AI check (optional)

Off until you set it up in **Settings → AI check**. Use a model on your computer (Ollama, LM Studio), on a computer in your home, or a service with a key (Anthropic, OpenAI, OpenRouter, Gemini and more).

In the simple way, AI reads what you wrote under a heading with the thing's name, in the note you last wrote in. It says right or wrong, and lists up to 3 things you got right and up to 3 you missed. You still choose.

- It sends what you wrote and a short part of the note (about 600 tokens), and asks for a short reply (at most 220 tokens).
- The same text is never sent twice: results are kept.
- Your key is kept in Obsidian's key store on this device, not in the plugin's data file.
- It only sends text when you press **Check with AI**, or after each check if you turn on **Check by itself**.

## Network use

The plugin uses the network only for these things:

- The optional AI check, only after you set it up. When it looks for a model app on your own computer, it only asks `127.0.0.1`.
- The **Add a word** prompt, when you type a word: it asks [Datamuse](https://www.datamuse.com/api/) (`api.datamuse.com`, free, no account) for spelling suggestions and a short meaning. Only the word you type is sent. Nothing else is sent, and nothing is sent when the prompt is closed.
- **Word details** (on by default, turn off in **Settings → Words**): for each saved word, once, it asks [dictionaryapi.dev](https://dictionaryapi.dev/) (`api.dictionaryapi.dev`, free, no account) and Datamuse for the word type, an example and synonyms. Only the word is sent. The answers are kept in the plugin's data file, so each word is asked only once. **Check my words** (Alt+K) also asks dictionaryapi.dev for each word it checks (kept after the first time) and sends AI a few of its meanings. **Explain this word** asks dictionaryapi.dev for the word you point at, only when you press its hotkey, and, with AI on, sends AI the word, your saved meaning and the sentence it is in.
- **The emoji picker** (turn off with **Find emoji online** in **Settings → Writing → Look**): once, it gets the emoji list from [Emojibase](https://emojibase.dev/) on jsDelivr (`cdn.jsdelivr.net`) and keeps it in the plugin's folder. It asks Datamuse for words like the note name you type, to find more emoji. Only that name is sent.

## If something goes wrong

- **A note jumps to its top by itself**: turn on **Settings → Reminders and keys → Record note jumps**. When it happens again, the plugin saves what happened just before in `jump-log.json` in its folder (no note text). Send that file with your bug report, then turn the setting off.
- **AI says it cannot connect**: the card says why (no key, the model app is not running, no network). Fix it in **Settings → AI check**. Everything else works without AI.
- Report bugs at [GitHub issues](https://github.com/Virus7976/obsidian-spaced-witing-repetition/issues).

## Install by hand

Copy `main.js`, `manifest.json` and `styles.css` from the latest release into `<your vault>/.obsidian/plugins/spaced-writing/`. Then turn it on in **Settings → Community plugins**.
