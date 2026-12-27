import { shouldForwardPostHogConsoleMethod } from '@gredice/js/observability';
import {
    createPostHogLogFlushScheduler,
    FetchOTLPLogExporter,
    getPostHogLogsUrl,
    POSTHOG_LOG_BATCH_DELAY_MS,
    POSTHOG_LOG_EXPORT_TIMEOUT_MS,
    POSTHOG_LOG_FALLBACK_DELAY_MS,
    POSTHOG_LOG_FLUSH_TIMEOUT_MS,
    POSTHOG_LOG_INITIAL_FAILURE_BACKOFF_MS,
    POSTHOG_LOG_MAX_FAILURE_BACKOFF_MS,
    POSTHOG_LOG_PROCESSOR_TIMEOUT_MS,
} from '@gredice/js/posthog-logs';
import { type Logger, logs, SeverityNumber } from '@opentelemetry/api';
import { resourceFromAttributes } from '@opentelemetry/resources';
import {
    BatchLogRecordProcessor,
    LoggerProvider,
} from '@opentelemetry/sdk-logs';
import { waitUntil } from '@vercel/functions';

type PostHogCaptureClient = {
    capture: (payload: {
        distinctId: string;
        event: string;
        properties?: Record<string, unknown>;
    }) => unknown;
};

export const POSTHOG_SERVICE_NAME = 'gredice-api';

const postHogConsoleForwardingKey = Symbol.for(
    `${POSTHOG_SERVICE_NAME}.console-forwarding`,
);

const postHogApiKey =
    process.env.NODE_ENV === 'development'
        ? undefined
        : (process.env.NEXT_PUBLIC_POSTHOG_KEY ??
          process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN);
const postHogServerHost =
    process.env.POSTHOG_SERVER_HOST ??
    process.env.NEXT_PUBLIC_POSTHOG_UI_HOST ??
    process.env.NEXT_PUBLIC_POSTHOG_HOST;

const postHogLogsUrl = getPostHogLogsUrl(postHogServerHost);

const noopPostHogClient: PostHogCaptureClient = {
    capture: () => undefined,
};

const originalConsole = {
    debug: console.debug.bind(console),
    error: console.error.bind(console),
    info: console.info.bind(console),
    log: console.log.bind(console),
    warn: console.warn.bind(console),
};

const postHogLogsExporter =
    postHogApiKey && postHogLogsUrl
        ? new FetchOTLPLogExporter({
              headers: {
                  Authorization: `Bearer ${postHogApiKey}`,
                  'Content-Type': 'application/json',
              },
              timeoutMillis: POSTHOG_LOG_EXPORT_TIMEOUT_MS,
              url: postHogLogsUrl,
          })
        : null;

const postHogLogsProcessor = postHogLogsExporter
    ? new BatchLogRecordProcessor({
          exportTimeoutMillis: POSTHOG_LOG_PROCESSOR_TIMEOUT_MS,
          exporter: postHogLogsExporter,
          scheduledDelayMillis: POSTHOG_LOG_FALLBACK_DELAY_MS,
      })
    : null;

export const loggerProvider = new LoggerProvider({
    processors: postHogLogsProcessor ? [postHogLogsProcessor] : [],
    resource: resourceFromAttributes({
        'service.name': POSTHOG_SERVICE_NAME,
        'service.namespace': 'gredice',
    }),
});

function flushLoggerProvider() {
    return loggerProvider.forceFlush({
        timeoutMillis: POSTHOG_LOG_FLUSH_TIMEOUT_MS,
    });
}

export function registerPostHogLoggerProvider() {
    if (process.env.NEXT_RUNTIME === 'nodejs') {
        logs.setGlobalLoggerProvider(loggerProvider);
    }
}

export function isPostHogLoggingEnabled(): boolean {
    return Boolean(postHogApiKey && postHogLogsUrl);
}

export function getPostHogLogger(scope = POSTHOG_SERVICE_NAME): Logger {
    return loggerProvider.getLogger(scope);
}

function stringifyConsoleArgument(value: unknown): string {
    if (value instanceof Error) {
        return value.stack ?? `${value.name}: ${value.message}`;
    }

    if (typeof value === 'string') {
        return value;
    }

    if (
        typeof value === 'number' ||
        typeof value === 'boolean' ||
        typeof value === 'bigint' ||
        typeof value === 'symbol' ||
        value === null ||
        value === undefined
    ) {
        return String(value);
    }

    try {
        return JSON.stringify(value);
    } catch {
        return Object.prototype.toString.call(value);
    }
}

const schedulePostHogLogFlush = createPostHogLogFlushScheduler({
    batchDelayMs: POSTHOG_LOG_BATCH_DELAY_MS,
    flush: () =>
        postHogLogsExporter?.forceFlushWithErrorPropagation(
            flushLoggerProvider,
        ) ?? flushLoggerProvider(),
    initialFailureBackoffMs: POSTHOG_LOG_INITIAL_FAILURE_BACKOFF_MS,
    maxFailureBackoffMs: POSTHOG_LOG_MAX_FAILURE_BACKOFF_MS,
    onPersistentError: (error, context) => {
        originalConsole.warn('PostHog log flush repeatedly failed', {
            ...context,
            error,
        });
    },
    registerBackgroundTask: waitUntil,
});

export function registerPostHogConsoleForwarding(): void {
    if (!isPostHogLoggingEnabled()) {
        return;
    }

    const globalState = globalThis as typeof globalThis & {
        [postHogConsoleForwardingKey]?: boolean;
    };

    if (globalState[postHogConsoleForwardingKey]) {
        return;
    }

    const consoleLogger = getPostHogLogger(`${POSTHOG_SERVICE_NAME}.console`);

    const wrapConsoleMethod = (
        method: keyof typeof originalConsole,
        severityNumber: SeverityNumber,
        severityText: string,
    ) => {
        if (!shouldForwardPostHogConsoleMethod(method)) {
            return;
        }

        const originalMethod = originalConsole[method];

        console[method] = (...args: unknown[]) => {
            originalMethod(...args);

            if (!isPostHogLoggingEnabled()) {
                return;
            }

            consoleLogger.emit({
                attributes: {
                    'console.method': method,
                    'posthog.log_type': 'console',
                },
                body: args.map(stringifyConsoleArgument).join(' '),
                severityNumber,
                severityText,
            });

            void schedulePostHogLogFlush();
        };
    };

    wrapConsoleMethod('debug', SeverityNumber.DEBUG, 'DEBUG');
    wrapConsoleMethod('log', SeverityNumber.INFO, 'INFO');
    wrapConsoleMethod('info', SeverityNumber.INFO, 'INFO');
    wrapConsoleMethod('warn', SeverityNumber.WARN, 'WARN');
    wrapConsoleMethod('error', SeverityNumber.ERROR, 'ERROR');

    globalState[postHogConsoleForwardingKey] = true;
}

export async function flushPostHogLogs(): Promise<void> {
    if (!isPostHogLoggingEnabled()) {
        return;
    }

    await schedulePostHogLogFlush();
}

let standaloneClient: PostHogCaptureClient | undefined;

export async function getPostHogClient({
    includeRequestContext = true,
}: {
    includeRequestContext?: boolean;
} = {}): Promise<PostHogCaptureClient> {
    if (!postHogApiKey) {
        return noopPostHogClient;
    }

    // The Next.js client adds session, device and window identifiers from
    // request cookies and tracing headers even with an explicit distinctId.
    if (!includeRequestContext) {
        const { PostHog } = await import('posthog-node');
        standaloneClient ??= new PostHog(postHogApiKey, {
            host: postHogServerHost,
            waitUntil,
        });
        return standaloneClient;
    }

    const { createPostHog } = await import('@posthog/next');
    const { getPostHog } = createPostHog({
        apiKey: postHogApiKey,
        options: postHogServerHost ? { host: postHogServerHost } : undefined,
    });

    return getPostHog();
}
