# Spaced Writing

Spaced repetition by writing. Each review asks about a topic in a new way. You write from memory, then see the note and check yourself.

Flashcards can teach you to recognise one card. Writing about an idea in different ways teaches the idea, so you can use it in real life.

## How to use it

1. Add the tag `#write` to a note. That note is now a topic. (Or run **Add or remove this note as a topic**.)
2. Click the pen icon, or run **Start a writing session**.
3. Read the question and write your answer.
4. Press **Check** (Ctrl+Enter, or Cmd+Enter on a Mac). The note shows under your answer.
5. Grade yourself: **Again**, **Hard**, **Good** or **Easy** (keys 1 to 4). The topic comes back when you are about to forget it.

## Questions it asks

Each review uses a different kind, never the same one twice in a row:

- Explain it in your own words
- Give a real example
- Describe a real moment when you would use it
- Explain it to a 10-year-old
- Connect it to another topic
- Why it matters
- What people often get wrong
- What it is easy to mix up with

Turn any of them off, or add your own, in **Settings → Prompts**.

## Commands

| Command | What it does |
| --- | --- |
| Start a writing session | Due topics first, then new ones. |
| Write about this note | One question about the open note, due or not. |
| Add or remove this note as a topic | Adds or removes the tag in the note's properties. |

There are no default hotkeys. Set your own in **Settings → Hotkeys**.

## Where answers go

**Settings → Saving answers**:

- **One note a day**: every answer from a day in one note. Use the same folder and date format as your daily notes to add answers to them.
- **One note a topic**: every answer about one topic in one note.
- **Do not save**.

Your topic notes are never changed by a session.

## Scheduling

Spaced Writing uses FSRS (Free Spaced Repetition Scheduler), the same kind of scheduler as modern Anki. Set the recall you want and the longest gap in **Settings → Scheduling**.

## Obsi apps

If you use ObsiRead, ObsiTube, ObsiLearn or Obsi Bible, the words you saved in them come into sessions too, with questions made for words ("Write a sentence about your own day that uses …"). Cards and quotes from `Obsi/Cards.md` come in as well. The plugin only reads these files. It never writes to them.

You see the **Obsi apps** settings page only when those files are in your vault.

## AI check (optional)

Off until you set it up in **Settings → AI check**. Use a model on your computer (Ollama, LM Studio), on a computer in your home, or a service with a key (Anthropic, OpenAI, OpenRouter, Gemini and more).

After you check an answer, AI suggests a grade and lists up to 3 things you got right and up to 3 you missed. You still choose the grade.

- It sends your answer and a short part of the note (about 600 tokens), and asks for a short reply (at most 220 tokens).
- The same answer is never sent twice: results are kept.
- Your key is kept in Obsidian's key store on this device, not in the plugin's data file.
- It only sends text when you press **Check with AI**, or after each check if you turn on **Check by itself**.

## Network use

The plugin uses the network only for the optional AI check, and only after you set it up. When it looks for a model app on your own computer, it only asks `127.0.0.1`.

## Install by hand

Copy `main.js`, `manifest.json` and `styles.css` from the latest release into `<your vault>/.obsidian/plugins/spaced-writing/`. Then turn it on in **Settings → Community plugins**.
