import { tokenize } from "./tokenizer";
import type { CommandSpec, DispatchResult, OptionSegment, ParseCandidate, ParseResult } from "./types";

function matchesLiteral(expected: string, current: string): boolean {
  return expected.toLowerCase() === current.toLowerCase();
}

type ParsedOptionValue = {
  option: OptionSegment<unknown, unknown>;
  value: unknown;
  consumed: number;
};

function parseOptionToken(token: string): { name: string; valueInToken: string | null } | null {
  if (token.startsWith("--") && token.length > 2) {
    const raw = token.slice(2);
    const eqIndex = raw.indexOf("=");
    if (eqIndex >= 0) {
      return {
        name: raw.slice(0, eqIndex),
        valueInToken: raw.slice(eqIndex + 1),
      };
    }
    return {
      name: raw,
      valueInToken: null,
    };
  }

  if (token.startsWith("-") && token.length > 1) {
    const raw = token.slice(1);
    const eqIndex = raw.indexOf("=");
    if (eqIndex >= 0) {
      return {
        name: raw.slice(0, eqIndex),
        valueInToken: raw.slice(eqIndex + 1),
      };
    }
    return {
      name: raw,
      valueInToken: null,
    };
  }

  return null;
}

function normalizeOptionNames(option: OptionSegment<unknown, unknown>): string[] {
  return [option.name, ...(option.aliases ?? [])].map((value) => value.trim().toLowerCase());
}

function tryParseOption(
  token: string,
  nextToken: string | undefined,
  options: OptionSegment<unknown, unknown>[],
): ParsedOptionValue | null {
  const parsedToken = parseOptionToken(token);
  if (!parsedToken) {
    return null;
  }

  const needle = parsedToken.name.trim().toLowerCase();
  const option = options.find((candidate) => normalizeOptionNames(candidate).includes(needle));
  if (!option) {
    return null;
  }

  const parser = option.parse ?? ((raw: string | null) => (raw === null ? true : raw));

  if (option.boolean) {
    const parsedValue = parser(parsedToken.valueInToken);
    if (parsedValue === null) {
      return null;
    }
    return {
      option,
      value: parsedValue,
      consumed: 1,
    };
  }

  const tokenValue = parsedToken.valueInToken ?? nextToken ?? null;
  const parsedValue = parser(tokenValue);
  if (parsedValue === null) {
    return null;
  }

  return {
    option,
    value: parsedValue,
    consumed: parsedToken.valueInToken !== null ? 1 : 2,
  };
}

export function parseCommand<C, R = unknown>(input: string, specs: CommandSpec<C, R>[], ctx: C): ParseResult<C, R> {
  const tokenized = tokenize(input);
  const candidates: ParseCandidate<C, R>[] = [];

  for (const spec of specs) {
    if (spec.available && !spec.available(ctx)) {
      continue;
    }

    const args: Record<string, unknown> = {};
    const options = (spec.options ?? []) as OptionSegment<unknown, unknown>[];
    const positionalTokens: string[] = [];
    const requiredOptions = new Set<string>();
    let matchedOptions = 0;
    let optionFailed = false;

    for (const opt of options) {
      if (opt.required) {
        requiredOptions.add(opt.name);
      }
    }

    for (let tokenIndex = 0; tokenIndex < tokenized.tokens.length; tokenIndex += 1) {
      const currentToken = tokenized.tokens[tokenIndex];
      const nextToken = tokenized.tokens[tokenIndex + 1];
      const parsedOption = tryParseOption(currentToken, nextToken, options);

      if (!parsedOption) {
        positionalTokens.push(currentToken);
        continue;
      }

      args[parsedOption.option.name] = parsedOption.value;
      requiredOptions.delete(parsedOption.option.name);
      matchedOptions += 1;

      if (parsedOption.consumed === 2) {
        tokenIndex += 1;
      }
    }

    for (const opt of options) {
      if (!(opt.name in args) && opt.defaultValue !== undefined) {
        args[opt.name] = opt.defaultValue;
      }
    }

    if (requiredOptions.size > 0) {
      optionFailed = true;
    }

    let tokenIndex = 0;
    let matchedSegments = 0;
    let failed = false;

    for (const segment of spec.segments) {
      const token = positionalTokens[tokenIndex];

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

      if (segment.greedy) {
        const rawGreedy = positionalTokens.slice(tokenIndex).join(" ");
        const parseGreedy = segment.parse ?? ((value: string) => value);
        const parsedGreedy = parseGreedy(rawGreedy);
        if (parsedGreedy === null) {
          failed = true;
          break;
        }

        args[segment.name] = parsedGreedy;
        tokenIndex = positionalTokens.length;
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

    if (failed || optionFailed) {
      continue;
    }

    const consumedTokens = tokenIndex;
    const executable = matchedSegments === spec.segments.length && consumedTokens === positionalTokens.length;

    if (consumedTokens < positionalTokens.length && !executable) {
      continue;
    }

    candidates.push({
      spec,
      matchedSegments,
      matchedOptions,
      consumedTokens,
      args,
      executable,
    });
  }

  const ranked = [...candidates].sort((left, right) => {
    if (left.executable !== right.executable) {
      return left.executable ? -1 : 1;
    }
    if (left.matchedOptions !== right.matchedOptions) {
      return right.matchedOptions - left.matchedOptions;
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
