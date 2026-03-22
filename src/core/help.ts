import type { CommandSegment, CommandSpec, OptionSegment } from "./types";

function printSegment(segment: CommandSegment<unknown>): string {
  if (segment.kind === "literal") {
    return segment.value;
  }

  const core = segment.required ?? true ? `<${segment.name}>` : `[${segment.name}]`;
  if (segment.greedy) {
    return `${core}...`;
  }
  return core;
}

function printOption(option: OptionSegment<unknown, unknown>): string {
  const aliases = option.aliases ?? [];
  const all = [option.name, ...aliases].map((value) => value.trim()).filter(Boolean);
  const printable = all.map((value) => (value.length === 1 ? `-${value}` : `--${value}`)).join("|");

  if (option.boolean) {
    return `[${printable}]`;
  }

  return `[${printable} <value>]`;
}

export type CommandHelpItem = {
  id: string;
  description: string;
  usage: string;
  aliases: string[];
};

export function commandUsage<C>(spec: CommandSpec<C, unknown>): string {
  const segments = spec.segments.map((segment) => printSegment(segment as CommandSegment<unknown>)).join(" ");
  const options = (spec.options ?? []).map((option) => printOption(option as OptionSegment<unknown, unknown>)).join(" ");
  return [segments, options].filter(Boolean).join(" ").trim();
}

export function buildHelp<C>(specs: CommandSpec<C, unknown>[]): CommandHelpItem[] {
  return specs
    .filter((spec) => !spec.hidden)
    .map((spec) => ({
      id: spec.id,
      description: spec.description,
      usage: commandUsage(spec),
      aliases: spec.aliases ?? [],
    }))
    .sort((left, right) => left.usage.localeCompare(right.usage));
}
