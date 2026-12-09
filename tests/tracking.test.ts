import test from "node:test";
import assert from "node:assert/strict";
import {
  tokenize,
  matchTranscript,
  sentencePosition,
  similarity,
} from "../lib/tracking.ts";
const script =
  "Every great video starts with a conversation. Not a perfect performance. Just an idea worth sharing and the confidence to say it in your own voice.";
const words = tokenize(script);
test("progresses word by word through interim recognition", () => {
  let position = 0;
  for (let i = 1; i <= words.length; i++) {
    position = Math.max(
      position,
      matchTranscript(
        words,
        words
          .slice(0, i)
          .map((w) => w.text)
          .join(" "),
        0,
      ),
    );
    assert.equal(position, i);
  }
});
test("skipped and extra words recover", () => {
  assert.equal(matchTranscript(words, "every video starts conversation", 0), 7);
  assert.equal(matchTranscript(words, "not um a perfect performance", 7), 11);
});
test("imperfect recognition matches", () => {
  assert.ok(similarity("conversasion", "conversation") > 0.8);
  assert.equal(
    matchTranscript(words, "every great video starts with a conversasion", 0),
    7,
  );
});
test("repeated words do not jump to unrelated occurrences", () => {
  assert.equal(matchTranscript(words, "every every great great video", 0), 3);
  assert.equal(matchTranscript(words, "quantum bananas eat spaceships", 7), 7);
});
test("a later sentence cannot pull tracking out of the reading area", () => {
  assert.equal(matchTranscript(words, "just an idea worth sharing", 7), 7);
});

test("phrases five to ten lines ahead never move the cursor", () => {
  const lines = [
    "Every great video starts with a conversation.",
    "Please take your time explaining this important idea.",
    "Our audience deserves clear examples and useful advice.",
    "Careful preparation makes difficult presentations feel much easier.",
    "Practice speaking naturally before turning on your camera.",
    "Bright orange butterflies drift silently across distant meadows.",
    "Frozen mountain peaks tower above ancient cedar forests.",
    "Curious dolphins explore sunken ships beneath turquoise waves.",
    "Copper kettles whistle loudly inside busy railway kitchens.",
    "Purple lanterns illuminate cobbled streets during autumn festivals.",
    "Silver spacecraft orbit mysterious planets beyond familiar galaxies.",
    "Quiet librarians arrange leather volumes beside marble columns.",
  ];
  const long = tokenize(lines.join("\n"));
  for (const cursor of [0, 8, 16]) {
    for (let line = 5; line <= 10; line++) {
      assert.equal(
        matchTranscript(long, lines[line], cursor, "en-US", cursor),
        cursor,
      );
      assert.equal(
        matchTranscript(long, lines[line], cursor, "en-US", cursor),
        cursor,
      );
    }
  }
});

test("old local matches cannot bridge an unread passage to a distant phrase", () => {
  const long = tokenize(
    "Every great video starts with a conversation. " +
      "Now we need to explain the details carefully and give everyone time to understand all of the important steps. " +
      "Finally the curtain falls and everyone heads home.",
  );
  assert.equal(
    matchTranscript(
      long,
      "every great video starts with a conversation finally the curtain falls and everyone heads home",
      0,
      "en-US",
      7,
    ),
    7,
  );
});

test("scattered matching words cannot skip most of an unread passage", () => {
  const passage = tokenize(
    "Alpha unseen missing\nBeta hidden skipped\nGamma quiet empty\nDelta plain foreign\nEpsilon absent details",
  );
  assert.equal(
    matchTranscript(passage, "alpha beta gamma delta epsilon", 0),
    0,
  );
});

test("a fast continuous phrase can advance across several lines when locally anchored", () => {
  assert.equal(matchTranscript(words, script, 0, "en-US", 0), words.length);
});

test("revised or repeated interim text cannot ratchet through repeated phrases", () => {
  const repeated = tokenize("Keep going keep going keep going and finish.");
  let cursor = matchTranscript(repeated, "keep going", 0, "en-US", 0);
  assert.equal(cursor, 2);
  for (let i = 0; i < 5; i++) {
    cursor = matchTranscript(repeated, "keep going", 0, "en-US", cursor);
    assert.equal(cursor, 2);
  }
  assert.equal(
    matchTranscript(repeated, "keep going keep going", 0, "en-US", cursor),
    4,
  );
});

test("a fresh recognition result resumes repeated words at its new anchor", () => {
  const repeated = tokenize("Keep going keep going go go forward.");
  assert.equal(matchTranscript(repeated, "keep going", 2, "en-US", 2), 4);
  assert.equal(matchTranscript(repeated, "go", 5, "en-US", 5), 6);
});
test("interim revision does not run away", () => {
  assert.equal(matchTranscript(words, "every great video", 0), 3);
  assert.equal(matchTranscript(words, "every great video", 0), 3);
});
test("multilingual tokenization and normalization", () => {
  assert.equal(
    matchTranscript(
      tokenize("Olá, mundo! Vamos começar.", "pt-PT"),
      "ola mundo",
      0,
      "pt-PT",
    ),
    2,
  );
  const ja = tokenize("今日は良い天気です。", "ja-JP");
  assert.ok(ja.length > 1);
  assert.equal(
    matchTranscript(ja, "今日は良い天気です", 0, "ja-JP"),
    ja.length,
  );
});
test("sentence navigation and boundaries", () => {
  assert.equal(sentencePosition(words, 0, 1), 7);
  assert.equal(sentencePosition(words, 8, -1), 0);
  assert.equal(sentencePosition(words, 0, -1), 0);
  assert.equal(matchTranscript([], "hi", 0), 0);
});

test("long continuous recognition moves its search window beyond 100 words", () => {
  const long = tokenize(
    Array.from({ length: 250 }, (_, i) => `marker${i}`).join(" "),
  );
  let cursor = 0;
  for (let i = 1; i <= long.length; i++) {
    cursor = Math.max(
      cursor,
      matchTranscript(
        long,
        long
          .slice(0, i)
          .map((w) => w.text)
          .join(" "),
        Math.max(0, cursor - 40),
        "en-US",
        cursor,
      ),
    );
    assert.equal(cursor, i);
  }
});

test("an aside containing script words holds position until a matching phrase returns", () => {
  const cursor = 7;
  for (const aside of [
    "I am thinking about a totally unrelated performance",
    "the weather is great and I have a question",
    "what I really wanted to say is something different",
  ])
    assert.equal(
      matchTranscript(words, aside, cursor, "en-US", cursor),
      cursor,
    );
  assert.equal(
    matchTranscript(
      words,
      "I am thinking about a totally unrelated performance not a perfect performance",
      cursor,
      "en-US",
      cursor,
    ),
    11,
  );
});

test("old matches in a cumulative interim transcript cannot advance during an aside", () => {
  const prefix = "every great video";
  const cursor = 3;
  assert.equal(
    matchTranscript(
      words,
      prefix +
        " actually let me explain why this is a completely different conversation",
      0,
      "en-US",
      cursor,
    ),
    cursor,
  );
  assert.equal(
    matchTranscript(
      words,
      prefix +
        " actually let me explain why this is a completely different conversation starts with a conversation",
      0,
      "en-US",
      cursor,
    ),
    7,
  );
});

test("isolated overlapping words cannot jump ahead", () => {
  assert.equal(matchTranscript(words, "performance", 7, "en-US", 7), 7);
  assert.equal(matchTranscript(words, "not", 7, "en-US", 7), 8);
});

test("previous sentence from completion returns to the last sentence", () => {
  const script = tokenize("First line. Last line.");
  assert.equal(sentencePosition(script, script.length, -1), 2);
  assert.equal(sentencePosition(script, script.length, 1), script.length);
});
test("sentence movement works with Arabic, Hindi and CR separators", () => {
  for (const sentence of [
    "كيف حالك؟ بخير",
    "आज शाम। कल",
    "Good morning\rNext",
  ]) {
    assert.equal(sentencePosition(tokenize(sentence), 0, 1), 2);
  }
});
