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
- **Picture**: a note that starts with a picture. Only the picture shows, until you check it.
- **Word**, **Card**, **Quote**: from the Obsi apps, if you use them.

## How much it shows

**Settings → Show**:

- **A few at a time** (the default): the sizes in **Topics** and **Obsi apps**. About 5 minutes.
- **Everything due**: every idea and word that is due or new.
- **Everything**: all of them. The ones due now are at the top.

Pills at the top of the list show one kind only: Ideas, Pictures, Words, Cards or Quotes.

![Everything, with the filter pills](docs/media/everything.png)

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

Suggested keys: **Alt+W** to start, **Alt+H** for a heading and **Alt+C** to check. The first time, the plugin asks if you want them. Change them in **Settings → Hotkeys**.

## Scheduling

Spaced Writing uses FSRS (Free Spaced Repetition Scheduler). Right brings a thing back later each time. Wrong brings it back tomorrow. Set the recall you want and the longest gap in **Settings → Scheduling**.

## Obsi apps

If you use ObsiRead, ObsiTube, ObsiLearn or Obsi Bible, the words you saved in them come into the list too. Cards and quotes from `Obsi/Cards.md` come in as well.

Reviews are shared with the apps (**Settings → Obsi apps → Share reviews with the apps**):

- **Both ways** (the default): a word you check here counts as reviewed in the apps, and a word you review in an app does not come up here too soon. Spaced Writing writes only its own file, `vocabulary-sw….json`, in each app's `Sync` folder. The apps read it like a file from another device. The apps' own files never change.
- **Read only**: Spaced Writing uses the apps' schedule and writes nothing.
- **Off**: each keeps its own schedule.

Only saved words share reviews. Cards and quotes in `Cards.md` keep their own schedule here.

You see the **Obsi apps** settings page only when those files are in your vault.

## AI check (optional)

Off until you set it up in **Settings → AI check**. Use a model on your computer (Ollama, LM Studio), on a computer in your home, or a service with a key (Anthropic, OpenAI, OpenRouter, Gemini and more).

In the simple way, AI reads what you wrote under a heading with the thing's name, in the note you last wrote in. It says right or wrong, and lists up to 3 things you got right and up to 3 you missed. You still choose.

- It sends what you wrote and a short part of the note (about 600 tokens), and asks for a short reply (at most 220 tokens).
- The same text is never sent twice: results are kept.
- Your key is kept in Obsidian's key store on this device, not in the plugin's data file.
- It only sends text when you press **Check with AI**, or after each check if you turn on **Check by itself**.

## Network use

The plugin uses the network only for the optional AI check, and only after you set it up. When it looks for a model app on your own computer, it only asks `127.0.0.1`.

## Install by hand

Copy `main.js`, `manifest.json` and `styles.css` from the latest release into `<your vault>/.obsidian/plugins/spaced-writing/`. Then turn it on in **Settings → Community plugins**.
