---
name: update-questions
description: Add, change or remove revision questions, modules, subjects or semesters in this repository. Use for any request about question content. Covers the file format and which files to leave unread.
---

# Updating questions

Each module is one self-contained file. Work only inside the subject's folder:

```
content/sem-7/<subject>/subject.json     name and code
content/sem-7/<subject>/module-1.json    questions for module 1
content/sem-7/<subject>/images/          optional pictures
```

Nothing else needs editing. The build finds new folders and files by itself, so there is no list to update.

## Save tokens

- Do not read `site/`, `scripts/`, or any other subject's folder.
- To see what a module already has, run `node scripts/check.mjs sem-7/<subject> --list 1`. It prints the sources used and one line per question. Search the file for an `id` and read only those lines when you change a question.
- `sources` in a module names the course files its questions already cover. Open only the course files that are not listed, unless asked to redo them.

## Steps

1. Run the `--list` command above for the module (skip this if the module is new).
2. Read the course material for that module only.
3. Write or edit `module-<n>.json`, and add new course files to `sources`.
4. Run `node scripts/check.mjs sem-7/<subject>` and fix what it reports.
5. Commit only that subject's folder.

New subject: create the folder (lowercase, hyphens) with `subject.json` first. New semester: create `content/sem-<n>/`.

## subject.json

```json
{ "name": "Computer Networks", "code": "BCSE308L" }
```

`code` is optional. A subject that lives on another website has a link and no modules:

```json
{ "name": "AWS", "link": "https://example.github.io/site/" }
```

## module-<n>.json

```json
{
  "title": "Title of the module from the syllabus",
  "sources": ["Module 1/lecture-1.pdf"],
  "questions": [
    {
      "id": "osi-routing-layer",
      "type": "mcq",
      "topic": "OSI model",
      "q": "Which layer chooses the path a packet takes?",
      "correct": "Network",
      "wrong": ["Transport", "Data link", "Session"],
      "explain": "Routing uses logical addresses, which belong to the network layer."
    },
    {
      "id": "tcp-features",
      "type": "multi",
      "topic": "Transport",
      "q": "Which of these does TCP provide?",
      "correct": ["Ordered delivery", "Flow control"],
      "wrong": ["Broadcast", "Fixed latency"],
      "explain": "TCP numbers its bytes and advertises a receive window."
    },
    {
      "id": "protocol-ports",
      "type": "match",
      "topic": "Ports",
      "q": "Match each protocol to its default port.",
      "pairs": [["HTTP", "80"], ["HTTPS", "443"], ["DNS", "53"]],
      "extra": ["25"],
      "explain": "Port 25 is SMTP."
    },
    {
      "id": "ipv4-size",
      "type": "fill",
      "topic": "Addressing",
      "q": "An IPv4 address has ___ bits and is written in ___ notation.",
      "blanks": [{ "number": 32 }, ["dotted decimal", "dotted-decimal"]],
      "explain": "Four octets of 8 bits each."
    }
  ]
}
```

Every question needs `id`, `type`, `topic`, `q` and `explain`. `image` is optional: a path inside the subject folder, such as `"images/tcp-states.png"`.

| Type | Use it for | Answer fields |
|---|---|---|
| `mcq` | One right answer, including true/false | `correct` is a string, `wrong` is a list (normally 3) |
| `multi` | Two or more right answers | `correct` and `wrong` are lists |
| `match` | Terms and definitions, items and categories | `pairs` of `[left, right]` (4 to 6 is best), optional `extra` right-hand decoys |
| `fill` | Key terms, values, short results | One `___` in `q` per blank, and `blanks` in the same order |

A `blanks` entry is a list of every accepted spelling, or `{"number": 3.5, "tolerance": 0.05}`. Case, extra spaces and hyphens are ignored when checking.

Text fields accept `` `code` ``, fenced code blocks, `**bold**`, line breaks (`\n`) and LaTeX math between `$` signs. In JSON a backslash is doubled: `"$\\frac{a}{b}$"`. Write a literal dollar sign as `\\$`.

## Writing good questions

- Take facts only from the course material. If the material looks wrong, tell the user instead of quietly changing it.
- Cover every topic in the module and use the type that suits the fact. Mix all four types.
- `id` is permanent, because saved progress uses it. Never rename or reuse one when editing.
- Keep `topic` names few and consistent in a module (about 4 to 10), because the site filters by them.
- Options are shuffled. Do not write "all of the above" or refer to an option by letter.
- Make wrong options plausible and about as long as the right one.
- `explain` says why the answer is right in one or two sentences.
- Do not mention the slide, page or lecture in a question.
