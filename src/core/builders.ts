import type {
  ArgumentSegment,
  CommandArgumentParseFn,
  CommandArgumentSuggestFn,
  CommandOptionParseFn,
  CommandOptionSuggestFn,
  CommandSpec,
  CommandSegment,
  LiteralSegment,
  OptionSegment,
} from "./types";

export abstract class ArgumentBuilder<C, R = unknown> {
  protected children: ArgumentBuilder<C, R>[] = [];
  protected commandExecute: ((ctx: C, args: Record<string, unknown>) => Promise<R> | R) | null = null;
  protected commandId?: string;
  protected commandDescription?: string;
  protected commandOptions?: OptionSegment<C, unknown>[];
  protected commandAliases?: string[];
  protected commandHidden?: boolean;
  protected commandAvailable?: (ctx: C) => boolean;

  public then(argument: ArgumentBuilder<C, R>): this {
    this.children.push(argument);
    return this;
  }

  public executes(execute: (ctx: C, args: Record<string, unknown>) => Promise<R> | R): this {
    this.commandExecute = execute;
    return this;
  }
  
  public id(id: string): this {
    this.commandId = id;
    return this;
  }

  public description(desc: string): this {
    this.commandDescription = desc;
    return this;
  }

  public options(opts: OptionSegment<C, unknown>[]): this {
    this.commandOptions = opts;
    return this;
  }

  public aliases(aliases: string[]): this {
    this.commandAliases = aliases;
    return this;
  }

  public hidden(hidden: boolean): this {
    this.commandHidden = hidden;
    return this;
  }

  public available(available: (ctx: C) => boolean): this {
    this.commandAvailable = available;
    return this;
  }

  public abstract getSegment(): CommandSegment<C>;
  
  public build(parentSegments: CommandSegment<C>[] = []): CommandSpec<C, R>[] {
    const specs: CommandSpec<C, R>[] = [];
    const segment = this.getSegment();
    const segments = [...parentSegments, segment];

    if (this.commandExecute) {
      specs.push({
        id: this.commandId ?? segments.map(s => s.kind === "literal" ? s.value : s.name).join("."),
        description: this.commandDescription ?? "No description",
        segments: segments,
        options: this.commandOptions,
        aliases: this.commandAliases,
        hidden: this.commandHidden,
        available: this.commandAvailable,
        execute: this.commandExecute,
      });
    }

    for (const child of this.children) {
      specs.push(...child.build(segments));
    }

    return specs;
  }
}

export class LiteralArgumentBuilder<C, R = unknown> extends ArgumentBuilder<C, R> implements LiteralSegment {
  readonly kind = "literal";
  
  constructor(public readonly value: string) {
    super();
    this.value = value.trim();
  }
  
  public getSegment(): LiteralSegment {
    return this;
  }
}

export class RequiredArgumentBuilder<C, R = unknown, T = string> extends ArgumentBuilder<C, R> implements ArgumentSegment<C, T> {
  readonly kind = "argument";
  
  constructor(
    public readonly name: string,
    public readonly parse?: CommandArgumentParseFn<T>,
    public readonly suggest?: CommandArgumentSuggestFn<C>,
    public readonly required: boolean = true,
    public readonly greedy: boolean = false,
  ) {
    super();
  }

  public getSegment(): ArgumentSegment<C, T> {
    return this;
  }
}

export function literal<C = unknown, R = unknown>(value: string): LiteralArgumentBuilder<C, R> {
  return new LiteralArgumentBuilder<C, R>(value);
}

export function argument<C, T = string, R = unknown>(
  name: string,
  opts?: {
    parse?: CommandArgumentParseFn<T>;
    suggest?: CommandArgumentSuggestFn<C>;
    required?: boolean;
    greedy?: boolean;
  },
): RequiredArgumentBuilder<C, R, T> {
  return new RequiredArgumentBuilder<C, R, T>(
    name,
    opts?.parse,
    opts?.suggest,
    opts?.required ?? true,
    opts?.greedy ?? false,
  );
}

export function option<C, T = unknown>(
  name: string,
  opts?: {
    aliases?: string[];
    parse?: CommandOptionParseFn<T>;
    suggest?: CommandOptionSuggestFn<C>;
    required?: boolean;
    boolean?: boolean;
    defaultValue?: T;
    description?: string;
  },
): OptionSegment<C, T> {
  return {
    kind: "option",
    name,
    aliases: opts?.aliases,
    parse: opts?.parse,
    suggest: opts?.suggest,
    required: opts?.required ?? false,
    boolean: opts?.boolean ?? false,
    defaultValue: opts?.defaultValue,
    description: opts?.description,
  };
}

export function command<C, R = unknown>(input: {
  id: string;
  description: string;
  segments: CommandSegment<C>[];
  options?: OptionSegment<C, unknown>[];
  aliases?: string[];
  hidden?: boolean;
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
