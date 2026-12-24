/* Daily Wisdom — quote search.
 *
 * Pure text logic, no DOM: app.js owns the search box and the cards. Runs over
 * the quotes the page has already loaded, so there is no index file to build
 * and nothing to call. Tested by scripts/search.test.mjs (npm run test:search).
 *
 * Each step runs only when the one before it came up short:
 *   1. every word matches somewhere in the quote, author, themes or reflection
 *   2. everyday words are widened to a theme ("stress" -> stoicism, attention)
 *   3. words found nowhere are treated as typos and corrected
 *   4. at least half the words match (a half-remembered quote)
 */
(function (root) {
  "use strict";

  // Where a word was found, in order of how much it says about the quote.
  var WEIGHT = { quote: 12, who: 6, tags: 3, desc: 1 };
  var PREFIX = 0.75;      // "stoic" found in "stoicism", against 1 for the whole word
  var VIA_CONCEPT = 0.5;  // per theme reached through CONCEPTS: below any real match
  var PHRASE = 100;       // the words as typed, in a row, in the quote itself
  var FEW = 3;            // fewer direct hits than this and CONCEPTS steps in
  var MAX_GUESS = 12;     // steps 2 and 4 are suggestions, so keep them short

  // Ignored unless they are all that was typed.
  var STOP = Object.create(null);
  ("a about an and are as at be but by did do does for from had has have he her him his how i if in " +
    "is it its me my not of on or our she so that the their them there these they this those to us " +
    "was we were what when with would you your").split(" ").forEach(function (w) { STOP[w] = true; });

  // Words readers type that the quotes rarely use, mapped to the themes that
  // answer them. Themes must come from the 14 in CLAUDE.md. A trailing * takes
  // any ending; leave it off where that would catch unrelated words
  // ("rich*" would catch Richard, "invest*" would catch investigate).
  var CONCEPTS = [
    ["stress* anxi* worry* worri* overwhelm* overthink* calm* peace*", ["stoicism", "attention"]],
    ["anger angry temper", ["stoicism", "kindness"]],
    ["sad sadness sorrow* grief griev* lonel* depress*", ["kindness"]],
    ["motivat* inspir*", ["action", "persistence"]],
    ["procrastinat* lazy laziness", ["action", "discipline"]],
    ["habit* routine* consisten* willpower", ["discipline", "persistence"]],
    ["success* ambition* ambitious", ["persistence", "action"]],
    ["fail* setback* resilien* grit perseverance struggl*", ["persistence", "courage"]],
    ["goal* meaning* career*", ["purpose", "action"]],
    ["fear* afraid confiden* brave* risk*", ["courage"]],
    ["money financ* rich riches invest investing investment* saving savings", ["wealth"]],
    ["fitness exercis* workout* gym sleep* diet", ["health"]],
    ["productiv* deadline*", ["time", "discipline"]],
    ["focus* distract* mindful* meditate meditation", ["attention"]],
    ["learn* study* studies educat* wisdom", ["knowledge"]],
    ["ego pride arrogan* humble", ["humility"]],
    ["compassion* empath* friend* relationship* gratitude grateful", ["kindness"]],
    ["integrity honest* leader*", ["character"]]
  ].reduce(function (out, row) {
    row[0].split(" ").forEach(function (key) {
      var open = key.slice(-1) === "*";
      out.push({ stem: open ? key.slice(0, -1) : key, open: open, themes: row[1] });
    });
    return out;
  }, []);

  /* ---------- text ---------- */

  // Letters that are not an accented form of another, so NFD leaves them alone.
  var FOLD = { "ø": "o", "æ": "ae", "œ": "oe", "ß": "ss", "ł": "l", "đ": "d", "þ": "th" };

  function fold(s) {
    return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
      .replace(/['’‘ʼ]/g, "")
      .replace(/[øæœßłđþ]/g, function (c) { return FOLD[c]; });
  }

  // Words with their positions, so the same split serves matching and
  // highlighting. "Don’t" is one word, folded to "dont".
  function tokens(text) {
    var re = /[\p{L}\p{M}\p{N}]+(?:['’‘ʼ][\p{L}\p{M}\p{N}]+)*/gu;
    var out = [], m;
    while ((m = re.exec(text || ""))) {
      out.push({ word: fold(m[0]), start: m.index, end: m.index + m[0].length });
    }
    return out;
  }
  function wordsOf(text) { return tokens(text).map(function (t) { return t.word; }); }

  // One letter, or only punctuation, is not yet something to search for.
  function usable(query) {
    return (String(query || "").match(/[\p{L}\p{N}]/gu) || []).length >= 2;
  }

  // How well a word on the page answers a typed term: 0, PREFIX or 1. Matches
  // from the start of the word only; "art" inside "heart" is noise. Very short
  // terms must match whole, except the last one, which is still being typed.
  function wordScore(term, word) {
    var t = term.word;
    if (word === t) return 1;
    if ((t.length > 2 || term.last) && word.indexOf(t) === 0) return PREFIX;
    var end = t.slice(-1);
    if (end === "y" && t.length > 4 && word.indexOf(t.slice(0, -1) + "i") === 0) return PREFIX; // happy -> happiness
    if (end === "s" && t.length > 3 && word === t.slice(0, -1)) return PREFIX;                  // habits -> habit
    return 0;
  }
  function bestScore(term, words) {
    var best = 0;
    for (var i = 0; i < words.length && best < 1; i++) best = Math.max(best, wordScore(term, words[i]));
    return best;
  }

  function conceptThemes(term) {
    var t = term.word, out = [];
    CONCEPTS.forEach(function (c) {
      var hit = t === c.stem || (c.open && t.indexOf(c.stem) === 0) ||
        (term.last && t.length > 3 && c.stem.indexOf(t) === 0); // "motiva", mid-word
      if (hit) c.themes.forEach(function (th) { if (out.indexOf(th) < 0) out.push(th); });
    });
    return out;
  }

  // Edit distance counting a swap of neighbours ("recieve") as one edit.
  function distance(a, b) {
    var prev2, prev = [], row, i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      row = [i];
      for (j = 1; j <= b.length; j++) {
        var same = a[i - 1] === b[j - 1];
        row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (same ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
          row[j] = Math.min(row[j], prev2[j - 2] + 1);
        }
      }
      prev2 = prev; prev = row;
    }
    return prev[b.length];
  }

  /* ---------- index ---------- */

  function create(quotes) {
    var vocab = new Map(); // word -> number of quotes it appears in
    var docs = quotes.map(function (q) {
      var quoteWords = wordsOf(q.quote);
      var fields = {
        quote: quoteWords,
        who: wordsOf((q.person || "") + " " + (q.author || "")),
        tags: (q.tags || []).map(fold),
        desc: wordsOf(q.description)
      };
      var seen = new Set();
      Object.keys(fields).forEach(function (f) {
        fields[f] = Array.from(new Set(fields[f]));
        fields[f].forEach(function (w) { seen.add(w); });
      });
      seen.forEach(function (w) { vocab.set(w, (vocab.get(w) || 0) + 1); });
      return { fields: fields, tags: q.tags || [], text: " " + quoteWords.join(" ") };
    });

    // One term against every quote.
    function scan(term, useConcepts) {
      var themes = useConcepts ? conceptThemes(term) : [];
      return docs.map(function (d) {
        var s = 0;
        for (var f in WEIGHT) s += WEIGHT[f] * bestScore(term, d.fields[f]);
        themes.forEach(function (th) { if (d.tags.indexOf(th) >= 0) s += VIA_CONCEPT; });
        return s;
      });
    }

    // Quotes matching at least `need` of the terms, best first, then newest.
    function match(terms, phrase, need, useConcepts) {
      var scans = terms.map(function (t) {
        var scores = scan(t, useConcepts);
        var found = scores.filter(Boolean).length;
        // A word few quotes contain says more than one most of them do.
        return { scores: scores, rarity: Math.log(1 + docs.length / (found || 1)) };
      });
      var hits = [];
      docs.forEach(function (d, i) {
        var matched = 0, score = 0;
        scans.forEach(function (s) {
          if (s.scores[i]) { matched++; score += s.scores[i] * s.rarity; }
        });
        if (matched < need) return;
        if (phrase && d.text.indexOf(" " + phrase) >= 0) score += PHRASE;
        hits.push({ i: i, score: score });
      });
      return hits.sort(function (a, b) { return b.score - a.score || b.i - a.i; });
    }

    // The nearest known word, for a term that matches nothing. Typos rarely
    // change the first letter or a short word, and guessing at either brings
    // back more nonsense than corrections.
    function correct(term) {
      var t = term.word;
      var max = t.length >= 8 ? 2 : t.length >= 5 ? 1 : 0;
      if (!max || conceptThemes(term).length) return null;
      var best = null, bestD = max + 1, known = false;
      vocab.forEach(function (count, w) {
        if (known || wordScore(term, w)) { known = true; return; }
        if (w[0] !== t[0] || Math.abs(w.length - t.length) > max) return;
        var d = distance(t, w);
        if (d < bestD || (d === bestD && best && count > vocab.get(best))) { best = w; bestD = d; }
      });
      return known ? null : best;
    }

    // -> { hits: [{ i, score }], terms, themes, corrected, partial }
    //    terms      what was matched, for highlighting
    //    themes     themes added through CONCEPTS, or []
    //    corrected  the query as respelled, or null
    //    partial    true when not every word was found
    function search(query) {
      var toks = tokens(query);
      var words = toks.map(function (t, n) { return { word: t.word, last: n === toks.length - 1 }; });
      var result = { hits: [], terms: [], themes: [], corrected: null, partial: false };
      if (!usable(query)) return result;

      function pick(list) {
        var content = list.filter(function (w) { return !STOP[w.word]; });
        return content.length ? content : list;
      }
      function phraseOf(list) {
        return list.length > 1 ? list.map(function (w) { return w.word; }).join(" ") : "";
      }
      // Steps 1 and 2.
      function attempt(list) {
        var terms = pick(list), phrase = phraseOf(list);
        result.terms = terms;
        result.hits = match(terms, phrase, terms.length, false);
        if (result.hits.length >= FEW) return;
        var themes = [];
        terms.forEach(function (t) {
          conceptThemes(t).forEach(function (th) { if (themes.indexOf(th) < 0) themes.push(th); });
        });
        if (!themes.length) return;
        var wider = match(terms, phrase, terms.length, true);
        if (wider.length > result.hits.length) {
          result.hits = wider.slice(0, MAX_GUESS);
          result.themes = themes;
        }
      }

      attempt(words);
      if (result.hits.length) return result;

      var changed = false;
      var respelled = words.map(function (w) {
        var fix = STOP[w.word] ? null : correct(w);
        if (!fix) return w;
        changed = true;
        return { word: fix, last: w.last };
      });
      if (changed) {
        result.corrected = respelled.map(function (w, n) {
          return w === words[n] ? query.slice(toks[n].start, toks[n].end) : w.word;
        }).join(" ");
        attempt(respelled);
        if (result.hits.length) return result;
      }

      var terms = pick(respelled);
      if (terms.length > 1) {
        result.hits = match(terms, phraseOf(respelled), Math.ceil(terms.length / 2), true).slice(0, MAX_GUESS);
        result.partial = result.hits.length > 0;
      }
      if (!result.hits.length) result.corrected = null;
      return result;
    }

    return { search: search };
  }

  /* ---------- showing why a quote matched ---------- */

  function termHits(text, terms) {
    var out = [];
    tokens(text).forEach(function (t) {
      for (var n = 0; n < terms.length; n++) {
        if (wordScore(terms[n], t.word)) { out.push({ start: t.start, end: t.end, term: n }); return; }
      }
    });
    return out;
  }

  // Text split into [{ text, hit }] for highlighting. When the match would
  // fall outside a clamped card (further in than `lead`), the text starts just
  // before the stretch that holds the most of what was typed.
  function segments(text, terms, lead) {
    text = String(text || "");
    var marks = termHits(text, terms), from = 0, out = [];

    if (lead != null && marks.length) {
      var best = marks[0], most = 0;
      marks.forEach(function (m, k) {
        var near = {};
        for (var j = k; j < marks.length && marks[j].start < m.start + 110; j++) near[marks[j].term] = true;
        var n = Object.keys(near).length;
        if (n > most) { most = n; best = m; }
      });
      if (best.start > lead) {
        from = text.lastIndexOf(" ", best.start - 30) + 1;
        if (from > 0) out.push({ text: "…", hit: false });
      }
    }

    var at = from;
    marks.forEach(function (m) {
      if (m.start < from) return;
      if (m.start > at) out.push({ text: text.slice(at, m.start), hit: false });
      out.push({ text: text.slice(m.start, m.end), hit: true });
      at = m.end;
    });
    if (at < text.length) out.push({ text: text.slice(at), hit: false });
    return out;
  }

  // What a card must add when the quote and byline alone do not show why it
  // matched: the themes responsible, or else the reflection, or nothing.
  function reason(q, result) {
    var visible = termHits(q.quote + " " + (q.author || ""), result.terms).map(function (m) { return m.term; });
    var missing = result.terms.filter(function (t, n) { return visible.indexOf(n) < 0; });
    if (!missing.length) return null;
    var themes = (q.tags || []).filter(function (tag) {
      return missing.some(function (t) { return wordScore(t, fold(tag)); });
    });
    if (!themes.length && termHits(q.description, missing).length) return { desc: missing };
    if (!themes.length) {
      themes = (q.tags || []).filter(function (tag) {
        return missing.some(function (t) { return conceptThemes(t).indexOf(tag) >= 0; });
      });
    }
    return themes.length ? { themes: themes } : null;
  }

  var api = { create: create, usable: usable, segments: segments, reason: reason, concepts: CONCEPTS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.DWSearch = api;
})(typeof window !== "undefined" ? window : this);
