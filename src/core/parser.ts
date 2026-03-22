import { tokenize } from "./tokenizer";
import type { CommandSpec, DispatchResult, ParseCandidate, ParseResult } from "./types";

function matchesLiteral(expected: string, current: string): boolean {
  return expected.toLowerCase() === current.toLowerCase();
}

export function parseCommand<C, R = unknown>(input: string, specs: CommandSpec<C, R>[], ctx: C): ParseResult<C, R> {
  const tokenized = tokenize(input);
  const candidates: ParseCandidate<C, R>[] = [];

  for (const spec of specs) {
    if (spec.available && !spec.available(ctx)) {
      continue;
    }

    const args: Record<string, unknown> = {};
    let tokenIndex = 0;
    let matchedSegments = 0;
    let failed = false;

    for (const segment of spec.segments) {
      const token = tokenized.tokens[tokenIndex];

      if (segment.kind === "literal") {
        if (!token) {
          break;
        }

        if (!matchesLiteral(segment.value, token)) {
          failed = true;
          break;
        }

        tokenIndex += 1;
        matchedSegments += 1;
        continue;
      }

      if (!token) {
        if (segment.required ?? true) {
          break;
        }
        matchedSegments += 1;
        continue;
      }

      const parse = segment.parse ?? ((value: string) => value);
      const parsed = parse(token);
      if (parsed === null) {
        failed = true;
        break;
      }

      args[segment.name] = parsed;
      tokenIndex += 1;
      matchedSegments += 1;
    }

    if (failed) {
      continue;
    }

    const consumedTokens = tokenIndex;
    const executable = matchedSegments === spec.segments.length && consumedTokens === tokenized.tokens.length;

    if (consumedTokens < tokenized.tokens.length && !executable) {
      continue;
    }

    candidates.push({
      spec,
      matchedSegments,
      consumedTokens,
      args,
      executable,
    });
  }

  const ranked = [...candidates].sort((left, right) => {
    if (left.executable !== right.executable) {
      return left.executable ? -1 : 1;
    }
    if (left.matchedSegments !== right.matchedSegments) {
      return right.matchedSegments - left.matchedSegments;
    }
    return right.consumedTokens - left.consumedTokens;
  });

  return {
    tokenized,
    candidates,
    best: ranked[0] ?? null,
  };
}

export async function dispatchCommand<C, R = unknown>(input: string, specs: CommandSpec<C, R>[], ctx: C): Promise<DispatchResult<R>> {
  const parsed = parseCommand(input, specs, ctx);
  const target = parsed.best;

  if (!target) {
    return {
      ok: false,
      error: "No matching command",
    };
  }

  if (!target.executable) {
    return {
      ok: false,
      error: "Incomplete command",
      commandId: target.spec.id,
    };
  }

  try {
    const value = await target.spec.execute(ctx, target.args);
    return {
      ok: true,
      value,
      commandId: target.spec.id,
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Command execution failed",
      commandId: target.spec.id,
    };
  }
}
