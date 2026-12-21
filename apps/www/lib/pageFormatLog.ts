import { SeverityNumber } from '@opentelemetry/api';
import { waitUntil } from '@vercel/functions';
import type { NextRequest } from 'next/server';
import {
    flushPostHogLogs,
    getPostHogLogger,
    isPostHogLoggingEnabled,
    POSTHOG_SERVICE_NAME,
} from './posthog-server';

const logger = getPostHogLogger(`${POSTHOG_SERVICE_NAME}.page-format`);

// Stable, self-reported user-agent names. These are never proof of identity.
const crawlerNames = [
    'OAI-SearchBot',
    'ChatGPT-User',
    'GPTBot',
    'Claude-SearchBot',
    'Claude-User',
    'ClaudeBot',
    'Claude-Web',
    'Perplexity-User',
    'PerplexityBot',
    'Googlebot',
    'Google-NotebookLM',
    'Google-Agent',
    'bingbot',
    'DuckAssistBot',
    'DuckDuckBot',
    'Bravebot',
    'Applebot',
    'Amazonbot',
    'Cloudflare-AI-Search',
    'CCBot',
    'meta-externalagent',
    'Meta-ExternalFetcher',
    'MistralAI-User',
    'YouBot',
    'OraBot',
    'ShapBot',
    'Lightpanda',
    'Bytespider',
    'FacebookBot',
    'Diffbot-User',
    'AI2Bot',
    'TikTokSpider',
    'PanguBot',
    'Timpibot',
    'Anomura',
    'QualifiedBot',
    'KlaviyoAIBot',
    'amazon-kendra',
    'atlassian-bot',
    'omgili',
];
const crawlerPattern = new RegExp(`\\b(${crawlerNames.join('|')})\\b`, 'i');

function crawlerName(userAgent: string) {
    if (/\bclaude-code\//i.test(userAgent)) return 'Claude Code';
    const token = crawlerPattern.exec(userAgent)?.[1]?.toLowerCase();
    if (token) return crawlerNames.find((name) => name.toLowerCase() === token);
    if (/bot\b|crawler|spider/i.test(userAgent)) return 'Other bot';
}

export function logPageFormat(
    request: NextRequest,
    pathname: string,
    delivery: 'explicit' | 'negotiated',
    response?: Response,
) {
    if (!isPostHogLoggingEnabled()) return;
    const userAgent = request.headers.get('user-agent') ?? '';
    // A Markdown render's own anonymous HTML read is not a second visitor.
    if (userAgent.startsWith('GrediceMarkdown/')) return;
    const crawler = crawlerName(userAgent);
    // HTML is selected in Proxy, before the final route status is known.
    // Avoid logging normal browser traffic.
    if (
        !response &&
        !crawler &&
        !/text\/markdown/i.test(request.headers.get('accept') ?? '')
    )
        return;

    const contentType = response?.headers.get('content-type');
    logger.emit({
        body: 'Public page format',
        severityNumber: SeverityNumber.INFO,
        severityText: 'INFO',
        attributes: {
            'posthog.log_type': 'page_format',
            'server.address': request.nextUrl.hostname,
            'http.method': request.method,
            'url.path': pathname,
            'crawler.name': crawler ?? 'Other',
            'page.delivery': delivery,
            'page.format': response
                ? (contentType?.split(';')[0] ?? 'none')
                : 'text/html',
            'page.stage': response ? 'response' : 'selection',
            ...(response && { 'http.response.status_code': response.status }),
            ...(contentType && {
                'http.response.header.content-type': contentType,
            }),
        },
    });
    waitUntil(flushPostHogLogs());
}
