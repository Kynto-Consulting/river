import type { TokenizedInput } from "./types";

export function tokenize(input: string): TokenizedInput {
  const raw = input ?? "";
  const hasTrailingSpace = /\s$/.test(raw);
  const tokens: string[] = [];

  let current = "";
  let quote: '"' | "'" | null = null;
  let escaping = false;

  for (const char of raw) {
    if (escaping) {
      current += char;
      escaping = false;
      continue;
    }

    if (char === "\\") {
      escaping = true;
      continue;
    }

    if (quote) {
      if (char === quote) {
        quote = null;
      } else {
        current += char;
      }
      continue;
    }

    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }

    if (/\s/.test(char)) {
      if (current.length > 0) {
        tokens.push(current);
        current = "";
      }
      continue;
    }

    current += char;
  }

  if (current.length > 0) {
    tokens.push(current);
  }

  return {
    raw,
    tokens,
    hasTrailingSpace,
  };
}
