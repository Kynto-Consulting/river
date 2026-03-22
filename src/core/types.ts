export type CommandArgumentParseFn<T = string> = (token: string) => T | null;
export type CommandArgumentSuggestFn<C> = (ctx: C, partial: string) => string[] | Promise<string[]>;
export type CommandOptionParseFn<T = unknown> = (token: string | null) => T | null;
export type CommandOptionSuggestFn<C> = (ctx: C, partial: string) => string[] | Promise<string[]>;

export type LiteralSegment = {
  kind: "literal";
  value: string;
};

export type ArgumentSegment<C, T = unknown> = {
  kind: "argument";
  name: string;
  parse?: CommandArgumentParseFn<T>;
  suggest?: CommandArgumentSuggestFn<C>;
  required?: boolean;
  greedy?: boolean;
};

export type OptionSegment<C, T = unknown> = {
  kind: "option";
  name: string;
  aliases?: string[];
  parse?: CommandOptionParseFn<T>;
  suggest?: CommandOptionSuggestFn<C>;
  required?: boolean;
  boolean?: boolean;
  defaultValue?: T;
  description?: string;
};

export type CommandSegment<C> = LiteralSegment | ArgumentSegment<C, unknown>;

export type CommandSpec<C, R = unknown> = {
  id: string;
  description: string;
  segments: CommandSegment<C>[];
  options?: OptionSegment<C, unknown>[];
  aliases?: string[];
  hidden?: boolean;
  available?: (ctx: C) => boolean;
  execute: (ctx: C, args: Record<string, unknown>) => Promise<R> | R;
};

export type TokenizedInput = {
  raw: string;
  tokens: string[];
  hasTrailingSpace: boolean;
};

export type ParseCandidate<C, R = unknown> = {
  spec: CommandSpec<C, R>;
  matchedSegments: number;
  matchedOptions: number;
  consumedTokens: number;
  args: Record<string, unknown>;
  executable: boolean;
};

export type ParseResult<C, R = unknown> = {
  tokenized: TokenizedInput;
  best: ParseCandidate<C, R> | null;
  candidates: ParseCandidate<C, R>[];
};

export type SuggestionItem = {
  value: string;
  commandId: string;
  description: string;
  score?: number;
};

export type DispatchResult<R = unknown> = {
  ok: boolean;
  value?: R;
  error?: string;
  commandId?: string;
  suggestions?: string[];
};
