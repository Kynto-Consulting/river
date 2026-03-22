import { tokenize } from "./tokenizer";
import type { CommandSpec, SuggestionItem } from "./types";

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function uniqSuggestions(input: SuggestionItem[]): SuggestionItem[] {
  const seen = new Set<string>();
  const output: SuggestionItem[] = [];

  for (const item of input) {
    const key = `${item.commandId}::${item.value.toLowerCase()}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    output.push(item);
  }

  return output;
}

function levenshtein(a: string, b: string): number {
  if (a === b) {
    return 0;
  }

  const matrix: number[][] = Array.from({ length: a.length + 1 }, (_, rowIndex) => {
    return Array.from({ length: b.length + 1 }, (_, colIndex) => {
      if (rowIndex === 0) {
        return colIndex;
      }
      if (colIndex === 0) {
        return rowIndex;
      }
      return 0;
    });
  });

  for (let rowIndex = 1; rowIndex <= a.length; rowIndex += 1) {
    for (let colIndex = 1; colIndex <= b.length; colIndex += 1) {
      const cost = a[rowIndex - 1] === b[colIndex - 1] ? 0 : 1;
      matrix[rowIndex][colIndex] = Math.min(
        matrix[rowIndex - 1][colIndex] + 1,
        matrix[rowIndex][colIndex - 1] + 1,
        matrix[rowIndex - 1][colIndex - 1] + cost,
      );
    }
  }

  return matrix[a.length][b.length];
}

function optionTokens(name: string, aliases?: string[]): string[] {
  const expanded = [name, ...(aliases ?? [])].map((entry) => entry.trim()).filter(Boolean);
  return expanded.flatMap((entry) => {
    if (entry.length === 1) {
      return [`-${entry}`];
    }
    return [`--${entry}`];
  });
}

export async function suggestCommand<C>(input: string, specs: CommandSpec<C, unknown>[], ctx: C, limit = 12): Promise<SuggestionItem[]> {
  const tokenized = tokenize(input);
  const activeIndex = tokenized.hasTrailingSpace ? tokenized.tokens.length : Math.max(tokenized.tokens.length - 1, 0);
  const activeToken = tokenized.hasTrailingSpace ? "" : tokenized.tokens[activeIndex] ?? "";
  const suggestions: SuggestionItem[] = [];

  for (const spec of specs) {
    if (spec.available && !spec.available(ctx)) {
      continue;
    }

    let failed = false;

    for (let segmentIndex = 0; segmentIndex < activeIndex; segmentIndex += 1) {
      const segment = spec.segments[segmentIndex];
      const token = tokenized.tokens[segmentIndex];

      if (!segment || !token) {
        failed = true;
        break;
      }

      if (segment.kind === "literal") {
        if (segment.value.toLowerCase() !== token.toLowerCase()) {
          failed = true;
          break;
        }
        continue;
      }

      const parse = segment.parse ?? ((value: string) => value);
      if (parse(token) === null) {
        failed = true;
        break;
      }
    }

    if (failed) {
      continue;
    }

    const activeSegment = spec.segments[activeIndex];

    if (activeToken.startsWith("-")) {
      for (const opt of spec.options ?? []) {
        const possibleValues = optionTokens(opt.name, opt.aliases);
        for (const value of possibleValues) {
          if (!activeToken || normalize(value).startsWith(normalize(activeToken))) {
            suggestions.push({
              value,
              commandId: spec.id,
              description: opt.description ?? spec.description,
              score: 100,
            });
          }
        }
      }
      continue;
    }

    if (!activeSegment) {
      continue;
    }

    if (activeSegment.kind === "literal") {
      const literalValue = activeSegment.value;
      const normalizedLiteral = literalValue.toLowerCase();
      const normalizedActive = activeToken.toLowerCase();
      const distance = normalizedActive ? levenshtein(normalizedActive, normalizedLiteral) : 0;
      const prefixMatch = !activeToken || normalizedLiteral.startsWith(normalizedActive);
      const fuzzyMatch = !prefixMatch && normalizedActive.length >= 2 && distance <= 2;

      if (prefixMatch || fuzzyMatch) {
        suggestions.push({
          value: literalValue,
          commandId: spec.id,
          description: spec.description,
          score: prefixMatch ? 100 : Math.max(1, 70 - distance * 10),
        });
      }
      continue;
    }

    if (activeSegment.suggest) {
      const values = await activeSegment.suggest(ctx, activeToken);
      for (const value of values) {
        if (!activeToken || normalize(value).startsWith(normalize(activeToken))) {
          suggestions.push({
            value,
            commandId: spec.id,
            description: spec.description,
            score: 90,
          });
        }
      }
      continue;
    }

    if (!activeToken) {
      suggestions.push({
        value: `<${activeSegment.name}>`,
        commandId: spec.id,
        description: spec.description,
        score: 10,
      });
    }
  }

  const ranked = uniqSuggestions(suggestions).sort((left, right) => {
    const leftScore = left.score ?? 0;
    const rightScore = right.score ?? 0;
    if (leftScore !== rightScore) {
      return rightScore - leftScore;
    }
    return left.value.localeCompare(right.value);
  });

  return ranked.slice(0, limit);
}
