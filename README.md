# River

River is a composable command engine inspired by Brigadier.

It provides:
- Declarative command specs (literal and argument segments)
- Incremental parser and dispatcher
- Token-level suggestions and tab-completion hints
- Default argument parsers (int, float, boolean, enum, numeric ranges)
- Backend reader helpers to consume commands from API/CLI payloads

Primary target runtimes:
- Frontend command palettes
- Backend command routers
- CLI tools
- MCP and skills entrypoints

## Package

Package name:
- `@kynto/river`

Install after publish:

```bash
npm install @kynto/river
```

## Example

```ts
import {
	command,
	literal,
	argument,
	defaultArguments,
	enumSuggestions,
	dispatchCommand,
	RiverBackendReader,
} from "@kynto/river";

const specs = [
	command({
		id: "math.scale",
		description: "Scale values by numeric range",
		segments: [
			literal("scale"),
			argument("range", { parse: defaultArguments.rangeInt({ min: 1, max: 1000 }) }),
			argument("mode", {
				parse: defaultArguments.enum(["linear", "log"] as const),
				suggest: enumSuggestions(["linear", "log"] as const),
			}),
		],
		execute: async (_ctx, args) => args,
	}),
];

await dispatchCommand("scale 10..50 linear", specs, {});

const reader = new RiverBackendReader(specs, (envelope) => ({ actorId: envelope.actorId }));
await reader.dispatch({ command: "scale 10..20 log", actorId: "u_123" });
```

## Build

```bash
pnpm --filter @kynto/river build
```

## Typecheck

```bash
pnpm --filter @kynto/river typecheck
```
