export type RiverPlatform = "frontend" | "backend" | "cli" | "mcp";

export interface FeedbackRuntime {
  info(message: string): void;
  success(message: string): void;
  error(message: string): void;
}

export interface I18nRuntime {
  locale: string;
  t(key: string, fallback?: string): string;
}

export interface CommandRuntimeContext {
  platform: RiverPlatform;
  accessToken?: string | null;
  userId?: string | null;
  teamId?: string | null;
  boardId?: string | null;
}

export interface RiverRuntime {
  feedback: FeedbackRuntime;
  i18n?: I18nRuntime;
}
