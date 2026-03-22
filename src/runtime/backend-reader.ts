import { dispatchCommand, parseCommand } from "../core/parser";
import type { CommandSpec, DispatchResult, ParseResult } from "../core/types";

export type BackendCommandEnvelope = {
  command: string;
  actorId?: string;
  requestId?: string;
  metadata?: Record<string, unknown>;
};

export type BackendReaderDispatchResult<C, R = unknown> = {
  envelope: BackendCommandEnvelope;
  context: C;
  parsed: ParseResult<C, R>;
  dispatch: DispatchResult<R>;
};

export class RiverBackendReader<C, R = unknown> {
  constructor(
    private readonly specs: CommandSpec<C, R>[],
    private readonly resolveContext: (envelope: BackendCommandEnvelope) => C,
  ) {}

  parse(envelope: BackendCommandEnvelope): ParseResult<C, R> {
    const context = this.resolveContext(envelope);
    return parseCommand(envelope.command, this.specs, context);
  }

  async dispatch(envelope: BackendCommandEnvelope): Promise<BackendReaderDispatchResult<C, R>> {
    const context = this.resolveContext(envelope);
    const parsed = parseCommand(envelope.command, this.specs, context);
    const dispatch = await dispatchCommand(envelope.command, this.specs, context);

    return {
      envelope,
      context,
      parsed,
      dispatch,
    };
  }
}
