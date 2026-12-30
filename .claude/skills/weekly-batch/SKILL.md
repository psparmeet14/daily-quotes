---
name: weekly-batch
description: Prepare the next week of Daily Wisdom quotes, three from modern influential people and four from philosophers — pick them, find and verify short plain-language quotes word for word against original sources, write descriptions, schedule them, and open a pull request for the owner to approve. Run by the weekly routine, or manually ("prepare the next batch").
---

# Weekly batch: 3 modern and 4 classic quotes, verified, one pull request

You are preparing the next 7 days of quotes for dailywisdom365.com. The owner
reviews your pull request on a phone and merges it; the site then publishes
one quote per day at midnight IST on its own. Read `CLAUDE.md` first — its
rules for `tags` and `person` apply here.

The site's whole reputation is that its attributions are right. Several
quotes the owner prepared by hand this year needed corrections (a wrong
chapter, a line that was really someone's grandmother's, a "no source" quote
that turned out to have one). A wrong quote under someone's name is the
worst outcome — worse than a short batch. When in doubt, leave it out.

Two things the owner asked for in December 2026, after ten weeks of long
passages from old translations:

- **Modern people alongside the philosophers** — lines people know and share.
  These are also the lines most often pinned on the wrong person, so they get
  the same word-for-word check as everything else.
- **Plain, short quotes, from everyone.** A reader should get it in one
  reading, on a phone, with no footnote.

## Hard rules

- Never push to `main`. Work on a new branch (e.g. `batch/<first-date>`; if
  your environment assigns a branch, use that one).
- Change only `data/quotes.json`, and only by running `scripts/schedule-batch.mjs`.
  Never edit an existing entry.
- One commit, message exactly `Queue quotes for <first-date> to <last-date>`.
- Every quote must match a text you actually fetched in this run, word for
  word. Quote sites (Goodreads, BrainyQuote, AZQuotes, Wikiquote without a
  checked citation, Pinterest, other people's blogs) are never evidence.

## 1. Check whether a batch is needed

```bash
git fetch origin '+refs/heads/*:refs/remotes/origin/*'
git checkout origin/main -- data/quotes.json   # measure the queue as main has it
node scripts/queue-status.mjs
curl -s "https://api.github.com/repos/psparmeet14/daily-quotes/pulls?state=open"
git log --remotes=origin --not origin/main --format='%h %s (%D)' | grep 'Queue quotes for'
```

Stop, and say why in one line, if any of these hold:
- an open pull request's title starts with `Queue quotes for`, or the last
  command prints a batch still waiting for review — a second batch would
  claim the same dates. If it prints a branch with no open pull request, look
  at `…/pulls?state=closed&head=psparmeet14:<branch>`: closed without merging
  means the owner turned that batch down, so ignore it and carry on;
- `days` is 8 or more — the queue is healthy;
- `complete=true` — the 365-day cycle is full.

## 2. Pick the people

```bash
node scripts/pick-voices.mjs 7 3
```

This returns two groups, `modern` (3 picks) and `classic` (4 picks), each
with 3 alternates: least-quoted first, random among equals, nobody quoted in
the last 21 days. Each person comes with suggested sources and a `beware`
list of famous lines that are *not* theirs. Use the picks; if one yields
nothing usable after a real attempt, swap in an alternate **from the same
group**, so the week stays three and four. Do not pick names yourself.

## 3. Choose a quote people can take in at a glance

This applies to both groups, before any verifying:

- **Aim for 25 words or fewer.** Over 35 words or 220 characters is refused
  by the scheduling script. One sentence is ideal, two is fine.
- **Everyday modern English.** No thee, thou, hath or "perceiv'd" (the script
  refuses the common ones), and none of the harder cases it cannot see:
  inverted word order ("What so great happiness as to be beloved"), allusions that need explaining ("the wily Hippomenes"),
  technical terms, a "he" or "this" pointing at something not in the quote.
- **It must mean something to a stranger, on its own,** about living better:
  character, work, time, wealth, health, courage, kindness, attention, purpose.
- Ask: would someone send this to a friend? If it needs the description to
  make sense, keep looking. Most philosophers have a line like "There is no
  magic like a good turn" (Gracián); it takes more reading to find.

## 4a. Verify the modern quotes

1. **Start from a line people actually share**, using web search to find
   candidates (without web search, read their sources and pick the line). The person's famous line is welcome if it is genuinely theirs
   and not already on the site. Nothing from their `beware` list.
2. **Find where they said it**: the talk, speech, essay, letter, interview or
   book. Their `sources` are the place to start. Accept only the original
   (their own site, the publisher, the university or body that hosted the
   speech, an official transcript) or a full transcript or complete interview
   from a named news organisation. Quote sites, listicles, LinkedIn posts,
   "quote of the day" articles and social-media images are never evidence,
   however many of them agree.
3. **Fetch that page** from its own site:
   ```bash
   curl -sSL -m 60 -o /tmp/texts/<name>.html -w '%{http_code}\n' "<original URL>"
   ```
   Only sites in the environment's allowed domains can be reached. If the
   output says the network settings don't allow the host, or the site answers
   with a 403 or a "checking your browser" page, do not retry: try the
   person's next source, then an alternate, and name the host in the report
   so the owner can add it. Do not use web.archive.org; it drops every
   connection from cloud sessions (24 Dec 2026).
4. **Match it word for word** with `node scripts/verify-quote.mjs`. It must
   print FOUND. Use the wording in the source, even where the version going
   round differs; if the popular version is a paraphrase, the source's own
   words are the quote.
5. **Check it is theirs.** Read the lines around it: people quote others in
   speeches (Steve Jobs did not coin "Stay hungry, stay foolish"; he says so).
   For any famous line, also search `"<quote>" quote investigator`. If it
   traces to someone else, drop it.
6. **Copyright.** Modern words belong to whoever wrote them. Quote one or two
   sentences at most, always with the work and year. Never lyrics, poems,
   film or advertising lines, and never more than two quotes from one book or
   talk across the whole site.

If nothing by a pick survives this, use a modern alternate. If the
alternates run out too, or no modern page can be fetched at all, fill the
remaining days with verified philosophers (`node scripts/pick-voices.mjs 7 5`
lists more alternates): a full week of real quotes matters more than the mix.
Say in the report exactly what failed, so the owner can fix it.

## 4b. Verify the philosophers

For each philosopher:

1. **Fetch the text** to a file outside the repo (`curl -sL -o /tmp/texts/<name>.txt <url>`).
   Use a source from their entry, or another public-domain edition of the same work:
   - Project Gutenberg: `https://www.gutenberg.org/cache/epub/<id>/pg<id>.txt`
   - archive.org scans — find the item, then its OCR text:
     `curl -s -G https://archive.org/advancedsearch.php --data-urlencode "q=title:(<title>) AND creator:(<translator>) AND mediatype:texts" --data-urlencode "fl[]=identifier" --data-urlencode "fl[]=year" --data-urlencode output=json`,
     then the `*_djvu.txt` file listed by `https://archive.org/metadata/<identifier>/files`,
     downloaded from `https://archive.org/download/<identifier>/<file>`. Check
     the volume: multi-volume works are often mislabelled.
   - Wikisource (API `action=parse`), classics.mit.edu (https only),
     LacusCurtius (penelope.uchicago.edu — Loeb translations up to 1929),
     suttacentral.net (API), accesstoinsight.org, api.banidb.com (Guru Granth Sahib page lookups).
   - **Blocked — don't use:** sacred-texts.com (Cloudflare challenge; get the
     same books from archive.org) and ctext.org (forbids automated access).
     accesstoinsight.org is unreachable from the cloud environment; use
     suttacentral.net for Buddhist texts.
   - Sites sometimes fail on the first request (Gutenberg timing out,
     Wikisource answering 429). Wait a few seconds and retry once before
     treating a source as unavailable.
2. **Choose a passage** that passes step 3. A famous line is fine if it is
   genuinely theirs. Nothing from their `beware` list. If one translation is
   too old-fashioned, try another public-domain one of the same work before
   giving up on the line.
3. **Verify it** with `node scripts/verify-quote.mjs /tmp/texts/<name>.txt "<quote>"`.
   It must print FOUND. The only edits allowed to the source wording:
   capitalise the first word, end at a semicolon or colon with a full stop,
   and run verse lines together as prose (lower-casing line-initial
   capitals). Never stitch non-adjacent sentences; mark any words cut from
   inside a sentence with "…". Take the book/chapter/section from the text
   itself, not from memory — and read the surrounding page, because the
   context is what the description is built on.
4. **Copyrighted works** (`copyrighted: true`): verify against a scan
   (archive.org full-text search, a publisher preview) and quote at most two
   sentences. If you cannot see the page, use an alternate.

If you cannot fetch a text, that philosopher is out for this week — use a
classic alternate rather than trusting memory.

## 5. Write the entry

```json
{
  "quote": "exact text as verified",
  "author": "Seneca, Moral Letters to Lucilius 13.4 (trans. Richard M. Gummere)",
  "person": "Seneca",
  "source": "https://the exact page or file you verified against",
  "description": "…",
  "simple": "…",
  "example": "…",
  "tags": ["stoicism", "attention"]
}
```

- **author** — the citation shown on the site: `Name, Work Book.Section (trans. Translator, Year)`.
  Use the conventions already in `data/quotes.json` (e.g. `Confucius, Analects 15.29 (trans. James Legge)`).
  For a modern person, the work or occasion and its date:
  `J.K. Rowling, Harvard commencement address, 5 June 2008`, `Morgan Housel, The Psychology of Money (2020)`.
- **person** — the exact `person` spelling from `data/philosophers.json` or `data/modern-voices.json`.
- **tags** — exactly two of the 14 themes in CLAUDE.md. `stoicism` only for
  actual Stoics (Zeno, Epictetus, Seneca, Marcus Aurelius).
- **source** — required; the URL the passage was matched against.
- **description** — the part readers come back for. Before writing, read the
  15 most recent descriptions in `data/quotes.json` and match that voice:
  - 3–6 sentences, roughly 300–520 characters, straight apostrophes.
  - Open with one concrete piece of context: who was writing, when, to whom,
    or what argument the passage sits in.
  - Then what a casual reading misses — the exact word that matters, the
    line that follows, the qualification the author makes.
  - End on a plain, practical point. No sermonising.
  - No exclamation marks, rhetorical-question chains, "timeless wisdom",
    "in today's world", emojis or lists.
  - Every factual claim must come from the text you fetched or a reference
    you actually opened. If you are not sure of a fact, leave it out.

  Two examples of the voice:

  > Marcus ran an empire through war and plague and still had to talk himself out of bed, in a private notebook he never intended anyone to read. That is most of why the passage survives. Two things get lost when it becomes wake-up-early fuel. The work of a human being, in his ethics, meant acting decently toward other people rather than clearing a to-do list. And a few lines on he grants plainly that rest is necessary, arguing only that we overshoot on it and stop short on everything else.

  > Chanakya is usually cast as the Indian Machiavelli, and the Arthashastra does cover espionage and assassination in some detail. Then it says this. The reasoning is partly self-interested, since a contented population is a stable one, which makes it leverage rather than sentiment. It still sets a test most people in charge of something would fail: does your welfare actually move with theirs, or only with your standing.

- **simple** and **example** — slide 2 of the Instagram carousel, "In simple
  words". The description gives the story; this says plainly what the quote
  means, for someone who will read nothing else.
  - **simple**: 2–4 short sentences, at most 200 characters, in words a
    twelve-year-old knows. Say the idea itself, not who said it or when.
  - **example**: one ordinary situation that shows it, at most 160 characters:
    home, work, friends, money, a bus. Something most readers have lived.
  - **It must be true to the author.** Read the lines around the quote again
    and write only what they support. If the author has a reason or a limit
    that changes the meaning, include it (Hegel says leaders never learn from
    history *because* every age is different).
  - **It must hold up in real life.** No promises ("you will succeed"), no
    "always" or "never" that a reader can disprove in a second; prefer "can",
    "often", "usually". The example is a situation, never presented as a real
    event. No statistics, "studies show" or science claims.
  - The scheduling script and the PR check refuse text that is too long, has
    a sentence over 24 words, or makes a claim that needs a source.

  > **simple:** A real friend does not ask you to do something wrong. And if a friend does ask, you should say no.
  > **example:** A friend wants you to lie to their boss for them. You can care about them and still say no.

## 6. Schedule and check

Write the 7 entries as a JSON array to a file **outside the repo** (e.g.
`/tmp/batch.json`), then:

```bash
node scripts/schedule-batch.mjs /tmp/batch.json   # refuses long or old-fashioned quotes; assigns the next 7 dates, modern and classic taking turns
npm run check:dupes                               # DUPLICATE or AUTHOR NAMES problems: fix and redo
node scripts/check-batch.mjs origin/main          # must exit 0; its output is the PR description
```

If `check:dupes` reports DUPLICATE, replace that quote (restore
`data/quotes.json` with `git checkout data/quotes.json`, fix the batch file,
schedule again). SIMILAR is worth a look but not blocking.

## 7. Commit, push, open the pull request

```bash
git add data/quotes.json
git commit -m "Queue quotes for <first-date> to <last-date>"
git push -u origin HEAD
```

Open a pull request into `main` with the same title and the output of
`check-batch.mjs` as the description. If you cannot open pull requests from
your environment, pushing is enough: the "Check queued quotes" workflow opens
it automatically.

## 8. Report

Finish with a short summary: the pull request link, then one line per quote
(`date — person — first few words`), and anyone you swapped out and why.
