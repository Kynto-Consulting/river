import type { CommandArgumentParseFn, CommandArgumentSuggestFn, CommandOptionParseFn } from "./types";

export type NumberArgOptions = {
  min?: number;
  max?: number;
};

export type RangeArg<T extends number = number> = {
  start: T;
  end: T;
};

function withinRange(value: number, options?: NumberArgOptions): boolean {
  if (options?.min !== undefined && value < options.min) {
    return false;
  }
  if (options?.max !== undefined && value > options.max) {
    return false;
  }
  return true;
}

function normalizeBooleanToken(token: string): string {
  return token.trim().toLowerCase();
}

function parseStrictInt(token: string): number | null {
  if (!/^[+-]?\d+$/.test(token)) {
    return null;
  }
  const value = Number(token);
  return Number.isSafeInteger(value) ? value : null;
}

export const defaultArguments = {
  word: (): CommandArgumentParseFn<string> => (token) => token,

  string: (): CommandArgumentParseFn<string> => (token) => token,

  greedyString: (): CommandArgumentParseFn<string> => (token) => token,

  int:
    (options?: NumberArgOptions): CommandArgumentParseFn<number> =>
    (token) => {
      const parsed = parseStrictInt(token);
      if (parsed === null) {
        return null;
      }
      return withinRange(parsed, options) ? parsed : null;
    },

  float:
    (options?: NumberArgOptions): CommandArgumentParseFn<number> =>
    (token) => {
      if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(token)) {
        return null;
      }
      const parsed = Number(token);
      if (!Number.isFinite(parsed)) {
        return null;
      }
      return withinRange(parsed, options) ? parsed : null;
    },

  boolean: (): CommandArgumentParseFn<boolean> => (token) => {
    const normalized = normalizeBooleanToken(token);
    if (["true", "1", "yes", "y", "on"].includes(normalized)) {
      return true;
    }
    if (["false", "0", "no", "n", "off"].includes(normalized)) {
      return false;
    }
    return null;
  },

  enum:
    <T extends string>(allowed: readonly T[]): CommandArgumentParseFn<T> =>
    (token) => {
      const found = allowed.find((item) => item.toLowerCase() === token.toLowerCase());
      return found ?? null;
    },

  rangeInt:
    (options?: NumberArgOptions): CommandArgumentParseFn<RangeArg<number>> =>
    (token) => {
      const [rawStart, rawEnd] = token.split("..", 2);
      if (!rawStart || !rawEnd) {
        return null;
      }
      const start = defaultArguments.int(options)(rawStart);
      const end = defaultArguments.int(options)(rawEnd);
      if (start === null || end === null) {
        return null;
      }
      if (start > end) {
        return null;
      }
      return { start, end };
    },

  rangeFloat:
    (options?: NumberArgOptions): CommandArgumentParseFn<RangeArg<number>> =>
    (token) => {
      const [rawStart, rawEnd] = token.split("..", 2);
      if (!rawStart || !rawEnd) {
        return null;
      }
      const start = defaultArguments.float(options)(rawStart);
      const end = defaultArguments.float(options)(rawEnd);
      if (start === null || end === null) {
        return null;
      }
      if (start > end) {
        return null;
      }
      return { start, end };
    },
};

export const defaultOptions = {
  boolean: (): CommandOptionParseFn<boolean> => (token) => {
    if (token === null) {
      return true;
    }
    const normalized = normalizeBooleanToken(token);
    if (["true", "1", "yes", "y", "on"].includes(normalized)) {
      return true;
    }
    if (["false", "0", "no", "n", "off"].includes(normalized)) {
      return false;
    }
    return null;
  },

  int:
    (options?: NumberArgOptions): CommandOptionParseFn<number> =>
    (token) => {
      if (token === null) {
        return null;
      }
      const parsed = parseStrictInt(token);
      if (parsed === null) {
        return null;
      }
      return withinRange(parsed, options) ? parsed : null;
    },

  float:
    (options?: NumberArgOptions): CommandOptionParseFn<number> =>
    (token) => {
      if (token === null) {
        return null;
      }
      if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(token)) {
        return null;
      }
      const parsed = Number(token);
      if (!Number.isFinite(parsed)) {
        return null;
      }
      return withinRange(parsed, options) ? parsed : null;
    },

  string: (): CommandOptionParseFn<string> => (token) => {
    if (token === null) {
      return null;
    }
    return token;
  },
};

export function enumSuggestions<T extends string>(allowed: readonly T[]): CommandArgumentSuggestFn<unknown> {
  return async (_ctx, partial) => {
    const needle = partial.trim().toLowerCase();
    if (!needle) {
      return [...allowed] as string[];
    }
    return allowed.filter((item) => item.toLowerCase().startsWith(needle)) as string[];
  };
}
