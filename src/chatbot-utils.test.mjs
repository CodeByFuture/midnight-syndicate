import test from "node:test";
import assert from "node:assert/strict";

import {
  decodeSharePayload,
  detectLanguage,
  encodeSharePayload,
  estimateTokens,
  extractMemoryFacts,
  extractUrls,
  isYoutubeUrl,
} from "./utils.mjs";

test("estimateTokens returns a stable approximation", () => {
  assert.equal(estimateTokens(""), 0);
  assert.equal(estimateTokens("abcd"), 1);
  assert.equal(estimateTokens("abcdefgh"), 2);
});

test("detectLanguage recognizes different scripts", () => {
  assert.equal(detectLanguage("Hello world"), "English / Latin script");
  assert.equal(detectLanguage("مرحبا"), "Arabic");
  assert.equal(detectLanguage("こんにちは"), "Japanese");
});

test("extractMemoryFacts collects durable user facts", () => {
  const facts = extractMemoryFacts("My name is Sam. I live in Karachi. I like robotics.");
  assert.deepEqual(facts, ["My name is Sam.", "I live in Karachi.", "I like robotics."]);
});

test("share payload round trips through base64", () => {
  const payload = {
    title: "Demo",
    messages: [{ role: "assistant", content: "Hello" }],
  };
  assert.deepEqual(decodeSharePayload(encodeSharePayload(payload)), payload);
});

test("extractUrls and YouTube detection work together", () => {
  const urls = extractUrls("See https://example.com and https://youtu.be/demo123");
  assert.deepEqual(urls, ["https://example.com", "https://youtu.be/demo123"]);
  assert.equal(isYoutubeUrl(urls[1]), true);
});
