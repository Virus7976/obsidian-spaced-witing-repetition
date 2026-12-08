# Spaced Writing

Spaced repetition by writing. A few ideas, words and pictures show in the side bar. You write about them in your own note. Then you check what the note really says, and say if you had it right.

Writing about an idea in your own words teaches the idea, not one card.

![The side bar lists a few things to write about](docs/media/list.png)

## How to use it

1. Click **Add a note or folder…** in the side bar and pick one. Or right-click a note or folder and choose **Write about this later**. (A note with the tag `#write` counts too. Add more tags in **Settings → Topics**.)
2. Click the pen icon, or run **Start writing**. The side bar lists a few things.
3. Write about them in any note, with your own headings. Or run **Add a heading for the next one** (Alt+H): it puts the next name in as a heading.
4. Click one in the side bar. It shows what the note really says.
5. Click **Right** or **Wrong** (keys 2 and 1). It comes back when you are about to forget it.

![Click one to check it](docs/media/check.png)

## What shows in the list

- **Idea**: a note with the tag. Its name shows.
- **One part of an idea**: a note with two or more headings gives one topic for each heading, like "Heart: Valves". You write about one part at a time, and AI checks it against that part only. Turn it off in **Settings → Topics → Each heading is its own topic**.
- **Picture**: a note that starts with a picture. Only the picture shows, until you check it.
- **Word**, **Card**, **Quote**, **Highlight**: from the Obsi apps, if you use them.

Turn each kind on or off in **Settings → What it shows**.

## How much it shows

**Settings → Show**:

- **A few at a time** (the default): the sizes in **Topics** and **Obsi apps**. About 5 minutes.
- **Everything due**: every idea and word that is due or new.
- **Everything**: all of them. The ones due now are at the top.

The small button at the top of the list opens a menu. Show one kind only, sort by due date, name, kind or last answered, reverse the order, or hide the ones you answered. Your choice is kept.

![The filter and sort menu](docs/media/menu.png)

## Two ways to use it

**Settings → How it works**:

- **Simple** (the default): the plain list above.
- **Guided**: a different question for each one ("Give a real example", "Explain it to a 10-year-old", …), put into your note for you. You write under it. Turn questions on or off, or add your own, in **Settings → Prompts**.

## Commands

| Command | What it does |
| --- | --- |
| Start writing | Due ones first, then new ones. |
| Add a heading for the next one | Puts the next name into your note as a heading. A picture gets "Picture". |
| Check what I wrote | Opens the next one to check. |
| Write about this note | Only the open note, due or not. |
| Add or remove this note as a topic | Adds or removes the tag in the note's properties. |
| Add a card | Opens the New card form at the top of the side bar: a card (front and back) or a quote. **Ctrl+Enter** adds, **Esc** goes back to your note. Also the New card button in the side bar, the ribbon icon, and **Add as a card** when you right-click selected text. |
| Add a word | A prompt like the Quick switcher. Type a word, even with a typo, and press Enter. |
| Start a new list | A fresh list in the side bar now, even when one is up. Words that Check my words found used wrong or almost right go first, then what is due, then new ones. Also the list button at the top of the side bar. |
| Open all answered (button) | The double arrow at the top of the side bar opens every word you answered, to show its AI result. Click it again to close them all. |
| Go back to a checked paragraph | Put the cursor in a paragraph you checked with Check my words. Its results show in the side bar again, with no new AI call, on a page of their own. The back arrow goes to your list. Settings → AI check → Delete saved word checks deletes them. |
| Open my words | Every saved word, with your progress: new, learning, known, checked today, days in a row. Search, change a meaning, **I know it**, or delete. Also the book button in the side bar. |

Suggested keys: **Alt+W** to start, **Alt+H** for a heading, **Alt+C** to check, **Alt+N** to add a card and **Alt+D** to add a word. The first time, the plugin asks if you want them. Change them in **Settings → Hotkeys**.

## Scheduling

Spaced Writing uses FSRS-6 (Free Spaced Repetition Scheduler), with the same rules as the Obsi apps. So a thing gets the same next date here and on your phone.

- A new thing comes back after 1 minute (Wrong) or 10 minutes (Right), in the same list. One more Right and it goes to days.
- After that, Right brings it back later each time. Wrong brings it back in 10 minutes, then it starts to grow again.

## Obsi apps

If you use ObsiRead, ObsiTube, ObsiLearn or Obsi Bible, the words you saved in them come into the list too. Cards and quotes from `Obsi/Cards.md` come in as well, and highlights you picked to memorize in an app.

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

Cards and quotes in `Cards.md` keep their own schedule here.

### Card types in `Cards.md`

| Line | What you get |
| --- | --- |
| `Front :: Back` | A card: you see the front, then the back. |
| `Front ::: Back` | A two-way card: one question each way. |
| `{{c1::Paris}} is the capital of {{c2::France}}.` | A cloze: one question for each number, with that part hidden. `{{c1::Paris::a city}}` shows the hint "a city". |
| `> A quote` and then `— Who said it` | A quote. |

You do not have to type these. **New card** in the side bar writes them for you. To type a card in the editor (for example with Vim), open `Cards.md`, write the line, and use **Hide as cloze** (Ctrl+Shift+C) for a cloze. A card can have a picture: `![[photo.png]] What is this? :: A heron`.

Right-click a card, cloze, quote or word in the side bar to **Delete** it.

### Check my words

With AI on, press **Alt+K** (Check my words with AI) in a paragraph you wrote. Each saved word you used, even spelled wrong, opens under its row in the side bar: right, almost right or wrong, why, your sentence fixed, a word to use instead, and a sentence that uses it the right way. Almost right counts as Hard. **Check my words: mark right ones** (on) grades a word used right as Right. Turn on **Check my words: mark wrong ones** to grade those Wrong by themselves. Turn on **Check my words by itself** to check each paragraph when you finish it (a blank line under it). Turn on **Check my words: color them in my note** to give each checked word a green (right) or red (wrong) highlight in the note, with Obsidian's own colored highlights (`==🟢word==`).

### Words

- **Suggest my words**: while you write, a small box under a word shows your saved words that could go there ("teaching" shows "didactic"). **Tab** puts it in. Enter and every other key work as before.
- **Word details**: an open word shows its type, how to say it, an example and synonyms.
- **I know it**: right-click a word in the side bar. It stops coming up. **Learn it again** in My words.

Turn each one on or off in **Settings → Words**.

You see the **Obsi apps** settings page only when those files are in your vault.

## AI check (optional)

Off until you set it up in **Settings → AI check**. Use a model on your computer (Ollama, LM Studio), on a computer in your home, or a service with a key (Anthropic, OpenAI, OpenRouter, Gemini and more).

In the simple way, AI reads what you wrote under a heading with the thing's name, in the note you last wrote in. It says right or wrong, and lists up to 3 things you got right and up to 3 you missed. You still choose.

- It sends what you wrote and a short part of the note (about 600 tokens), and asks for a short reply (at most 220 tokens).
- The same text is never sent twice: results are kept.
- Your key is kept in Obsidian's key store on this device, not in the plugin's data file.
- It only sends text when you press **Check with AI**, or after each check if you turn on **Check by itself**.

## Network use

The plugin uses the network only for three things:

- The optional AI check, only after you set it up. When it looks for a model app on your own computer, it only asks `127.0.0.1`.
- The **Add a word** prompt, when you type a word: it asks [Datamuse](https://www.datamuse.com/api/) (`api.datamuse.com`, free, no account) for spelling suggestions and a short meaning. Only the word you type is sent. Nothing else is sent, and nothing is sent when the prompt is closed.
- **Word details** (on by default, turn off in **Settings → Words**): for each saved word, once, it asks [dictionaryapi.dev](https://dictionaryapi.dev/) (`api.dictionaryapi.dev`, free, no account) and Datamuse for the word type, an example and synonyms. Only the word is sent. The answers are kept in the plugin's data file, so each word is asked only once.

## Install by hand

Copy `main.js`, `manifest.json` and `styles.css` from the latest release into `<your vault>/.obsidian/plugins/spaced-writing/`. Then turn it on in **Settings → Community plugins**.
