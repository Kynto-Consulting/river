import type { ArgumentSegment, CommandArgumentParseFn, CommandArgumentSuggestFn, CommandSpec, CommandSegment, LiteralSegment } from "./types";

export function literal(value: string): LiteralSegment {
  return {
    kind: "literal",
    value: value.trim(),
  };
}

export function argument<C, T = string>(
  name: string,
  options?: {
    parse?: CommandArgumentParseFn<T>;
    suggest?: CommandArgumentSuggestFn<C>;
    required?: boolean;
  },
): ArgumentSegment<C, T> {
  return {
    kind: "argument",
    name,
    parse: options?.parse,
    suggest: options?.suggest,
    required: options?.required ?? true,
  };
}

export function command<C, R = unknown>(input: {
  id: string;
  description: string;
  segments: CommandSegment<C>[];
  available?: (ctx: C) => boolean;
  execute: (ctx: C, args: Record<string, unknown>) => Promise<R> | R;
}): CommandSpec<C, R> {
  return input;
}

export const argParsers = {
  string: (token: string) => token,
  number: (token: string) => {
    const value = Number(token);
    return Number.isFinite(value) ? value : null;
  },
  enum: <T extends string>(allowed: readonly T[]) => (token: string) => {
    const found = allowed.find((item) => item.toLowerCase() === token.toLowerCase());
    return found ?? null;
  },
};
