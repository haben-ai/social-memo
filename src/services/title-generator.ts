/**
 * Deterministic, local title generation. No network, no AI.
 * Picks the first meaningful sentence/line of the post and trims it to a readable length.
 */

export const TITLE_MAX_LENGTH = 90;
const MIN_MEANINGFUL = 12;

const URL_RE = /\bhttps?:\/\/\S+|\bwww\.\S+|\blnkd\.in\/\S+/gi;
const HASHTAG_LINE_RE = /^(\s*(hashtag\s*)?#[\p{L}\p{N}_]+\s*)+$/iu;
const LEADING_SYMBOLS_RE = /^[\s\p{Extended_Pictographic}\p{Emoji_Presentation}️‍⃣•·*\-–—>|:#.,!?"'“”‘’()[\]]+/u;
const TRAILING_SYMBOLS_RE = /[\s\p{Extended_Pictographic}\p{Emoji_Presentation}️‍•·*\-–—:|,;(]+$/u;

function cleanLine(line: string): string {
  return line
    .replace(URL_RE, ' ')
    .replace(/[​-‍⁠﻿]/g, '')
    .replace(/\s+/g, ' ')
    .replace(LEADING_SYMBOLS_RE, '')
    .replace(TRAILING_SYMBOLS_RE, '')
    .trim();
}

function firstSentence(text: string): string {
  // Split on sentence terminators followed by whitespace (keeps "e.g." mostly intact).
  const m = text.match(/^(.+?[.!?。])(\s|$)/u);
  return (m?.[1] ?? text).trim();
}

/** Truncate on a word boundary and add an ellipsis. */
export function truncateTitle(text: string, max: number = TITLE_MAX_LENGTH): string {
  if (text.length <= max) return text;
  const slice = text.slice(0, max - 1);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace > max * 0.6 ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[\s,;:.\-–—]+$/u, '')}…`;
}

export function generateTitle(text: string | null | undefined, authorName?: string | null): string {
  const lines = (text ?? '')
    .split(/\n+/)
    .filter((l) => !HASHTAG_LINE_RE.test(l.replace(URL_RE, ' ')))
    .map(cleanLine)
    .filter((l) => l.length > 0);

  // Prefer the first line that carries real content; short hook lines ("Big news!") are
  // joined with the following line so the title says what the post is about.
  let candidate = '';
  for (const line of lines) {
    const sentence = firstSentence(line);
    candidate = candidate ? `${candidate} ${sentence}` : sentence;
    if (candidate.length >= MIN_MEANINGFUL) break;
  }

  candidate = candidate.replace(/[.。]+$/u, '').trim();
  if (candidate.length > 0) return truncateTitle(candidate);

  const name = authorName?.trim();
  return name ? `Post by ${name}` : 'Untitled post';
}

/** Sanitize a user-edited title: trim, collapse whitespace, cap length. Empty -> null. */
export function sanitizeUserTitle(input: string): string | null {
  const t = input.replace(/\s+/g, ' ').trim();
  if (!t) return null;
  return t.slice(0, 200);
}
