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
    if (!activeSegment) {
      continue;
    }

    if (activeSegment.kind === "literal") {
      if (!activeToken || activeSegment.value.toLowerCase().startsWith(activeToken.toLowerCase())) {
        suggestions.push({
          value: activeSegment.value,
          commandId: spec.id,
          description: spec.description,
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
      });
    }
  }

  return uniqSuggestions(suggestions).slice(0, limit);
}
