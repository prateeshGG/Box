const SENSITIVE_FIELD = /token|receipt|authorization|secret|password|signature|cookie|jwt/i;

export interface CrashReportPayload {
  readonly message: string;
  readonly stack?: string;
  readonly context: Readonly<Record<string, string | number | boolean>>;
}

export interface CrashReporterSink {
  captureException(payload: CrashReportPayload): void;
}

export function scrubCrashContext(
  context: Readonly<Record<string, unknown>>,
): Record<string, string | number | boolean> {
  const scrubbed: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(context)) {
    if (SENSITIVE_FIELD.test(key)) {
      scrubbed[key] = '[REDACTED]';
    } else if (typeof value === 'string') {
      scrubbed[key] = value.startsWith('Bearer ') || value.length > 64 ? '[REDACTED]' : value;
    } else if (typeof value === 'number' || typeof value === 'boolean') {
      scrubbed[key] = value;
    } else {
      scrubbed[key] = '[OMITTED]';
    }
  }
  return scrubbed;
}

/**
 * Sentry-compatible crash reporter wrapper that strips tokens and receipts before dispatch.
 */
export class CrashReporter {
  private readonly sink: CrashReporterSink;

  public constructor(sink: CrashReporterSink) {
    this.sink = sink;
  }

  public captureError(error: Error, context: Readonly<Record<string, unknown>> = {}): void {
    this.sink.captureException({
      message: error.message,
      stack: error.stack,
      context: scrubCrashContext(context),
    });
  }
}
