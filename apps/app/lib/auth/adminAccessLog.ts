import 'server-only';

import { SeverityNumber } from '@opentelemetry/api';
import { waitUntil } from '@vercel/functions';
import { headers } from 'next/headers';
import { cache } from 'react';
import { readAdminPage } from '../../src/adminPageRequest';
import { getRequestAttribution } from '../../src/adminRequestAttribution';
import {
    flushPostHogLogs,
    getPostHogLogger,
    isPostHogLoggingEnabled,
    POSTHOG_SERVICE_NAME,
} from '../posthog-server';

type AdminOutcome = 'allowed' | 'unauthenticated' | 'forbidden' | 'error';

// The layout(s) and page authorize independently in the same RSC render.
// Deduplicate their audit records without caching any authorization decisions.
export const logAdminAccess = cache(async (outcome: AdminOutcome) => {
    try {
        if (!isPostHogLoggingEnabled()) return;
        const page = readAdminPage(await headers());
        if (!page) return;

        const { requestId } = await getRequestAttribution();
        getPostHogLogger(`${POSTHOG_SERVICE_NAME}.request`).emit({
            attributes: {
                'posthog.log_type': 'admin_access',
                'http.route': page.route,
                'auth.outcome': outcome,
                'request.format': page.format,
                'request.id': requestId,
            },
            body: 'Admin page access',
            severityNumber: SeverityNumber.INFO,
            severityText: 'INFO',
        });
        waitUntil(flushPostHogLogs());
    } catch {
        // Telemetry must never affect access or replace a Next.js auth interrupt.
    }
});
