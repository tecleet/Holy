import { normalizeEthiopic, tokenizeSearchQuery } from '@biblevdawit/core';

/**
 * Transient search-result highlighter using CSS Custom Highlight API (`CSS.highlights` + `TreeWalker`),
 * falling back cleanly to `<mark data-search-fallback="true">` wrapping when `!CSS.highlights`.
 */
export function applyTransientSearchHighlights(container: HTMLElement | null, query: string): () => void {
  // Clean up any prior fallback marks or CSS Highlights first
  clearFallbackMarks(container);
  if (typeof CSS !== 'undefined' && 'highlights' in CSS && CSS.highlights) {
    CSS.highlights.delete('search-match');
  }

  if (!container) return () => {};
  const tokens = tokenizeSearchQuery(query);
  if (tokens.length === 0) return () => {};

  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!parent || parent.closest('button, script, style')) continue;
    textNodes.push(node as Text);
  }

  // Use CSS Custom Highlight API when supported (zero DOM mutation)
  if (typeof CSS !== 'undefined' && 'highlights' in CSS && CSS.highlights && typeof Highlight !== 'undefined') {
    const ranges: Range[] = [];
    for (const textNode of textNodes) {
      const raw = textNode.textContent ?? '';
      const spans = findMatchSpans(raw, tokens);
      for (const [start, end] of spans) {
        const range = new Range();
        range.setStart(textNode, start);
        range.setEnd(textNode, end);
        ranges.push(range);
      }
    }
    if (ranges.length > 0) {
      const hl = new Highlight(...ranges);
      CSS.highlights.set('search-match', hl);
    }
    return () => {
      CSS.highlights?.delete('search-match');
    };
  }

  // Fallback for browsers without CSS.highlights: wrap text runs via DocumentFragment + <mark>
  for (const textNode of textNodes) {
    const raw = textNode.textContent ?? '';
    const spans = findMatchSpans(raw, tokens);
    if (spans.length === 0) continue;

    const frag = document.createDocumentFragment();
    let cursor = 0;
    for (const [start, end] of spans) {
      if (start > cursor) {
        frag.append(raw.slice(cursor, start));
      }
      const mark = document.createElement('mark');
      mark.dataset.searchFallback = 'true';
      mark.textContent = raw.slice(start, end);
      frag.append(mark);
      cursor = end;
    }
    if (cursor < raw.length) {
      frag.append(raw.slice(cursor));
    }
    textNode.replaceWith(frag);
  }

  return () => clearFallbackMarks(container);
}

function clearFallbackMarks(container: HTMLElement | null): void {
  if (!container) return;
  const marks = container.querySelectorAll('mark[data-search-fallback="true"]');
  marks.forEach((mark) => {
    const parent = mark.parentNode;
    if (!parent) return;
    parent.replaceChild(document.createTextNode(mark.textContent ?? ''), mark);
    parent.normalize();
  });
}

function findMatchSpans(raw: string, tokens: string[]): Array<[number, number]> {
  const lower = raw.toLowerCase();
  // Build index-preserving homophone-folded copy (preserve spaces & punctuation 1-to-1)
  const chars = Array.from(lower);
  const foldedChars = chars.map((ch) => {
    if (/\s/.test(ch)) return ' ';
    const mapped = normalizeEthiopic(ch);
    return mapped.length === 1 ? mapped : ch;
  });
  // Compute mapping from character index to UTF-16 code unit offset
  const utf16Offsets: number[] = [];
  let offset = 0;
  for (const ch of chars) {
    utf16Offsets.push(offset);
    offset += ch.length;
  }
  utf16Offsets.push(offset);

  const foldedStr = foldedChars.join('');
  const spans: Array<[number, number]> = [];

  for (const tok of tokens) {
    if (!tok) continue;
    let searchFrom = 0;
    while (searchFrom < foldedStr.length) {
      const idx = foldedStr.indexOf(tok, searchFrom);
      if (idx === -1) break;
      const startCodeUnit = utf16Offsets[idx] ?? idx;
      const endCharIdx = idx + tok.length;
      const endCodeUnit = utf16Offsets[endCharIdx] ?? startCodeUnit + tok.length;
      if (endCodeUnit > startCodeUnit && endCodeUnit <= raw.length) {
        spans.push([startCodeUnit, endCodeUnit]);
      }
      searchFrom = idx + Math.max(1, tok.length);
    }
  }

  spans.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const span of spans) {
    const prev = merged[merged.length - 1];
    if (!prev || span[0] >= prev[1]) {
      merged.push(span);
    } else if (span[1] > prev[1]) {
      prev[1] = span[1];
    }
  }
  return merged;
}

/**
 * Yield to the main thread during batched UI updates using `scheduler.yield()` with `setTimeout(0)` fallback.
 */
export async function yieldToMain(): Promise<void> {
  const win = window as unknown as { scheduler?: { yield?: () => Promise<void> } };
  if (win.scheduler && typeof win.scheduler.yield === 'function') {
    await win.scheduler.yield();
    return;
  }
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
}
