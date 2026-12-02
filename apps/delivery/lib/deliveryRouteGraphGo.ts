import 'server-only';

import { getVercelOidcTokenSync } from '@vercel/oidc';
import {
    type DeliveryRouteGraphPlan,
    prepareDeliveryRouteGraphSearch,
    type SolveDeliveryRouteGraphInput,
    solveDeliveryRouteGraph,
} from './deliveryRouteGraph';

const minimumNativeRouteGraphNodes = 12;
const minimumNativeRouteGraphWithWindowsNodes = 16;
const minimumNativeRouteGraphDensity = 0.9;

export function deliveryProductionVerificationToken(now = Date.now()) {
    const token = process.env.GREDICE_DELIVERY_PRODUCTION_VERIFY_TOKEN;
    const deadlineValue = process.env.GREDICE_DELIVERY_PRODUCTION_VERIFY_UNTIL;
    if (
        process.env.VERCEL_ENV !== 'production' ||
        !token ||
        token.length < 32 ||
        token === process.env.GREDICE_DELIVERY_GO_SECRET ||
        !deadlineValue ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(
            deadlineValue,
        )
    ) {
        return;
    }
    const deadline = Date.parse(deadlineValue);
    if (deadline > now && deadline - now <= 2 * 60 * 60 * 1_000) return token;
}

function workerConfig() {
    const previewHost = process.env.VERCEL_URL;
    const previewOrigin =
        process.env.VERCEL_ENV === 'preview' &&
        previewHost?.endsWith('.vercel.app')
            ? `https://${previewHost}`
            : undefined;
    const origin = process.env.GREDICE_DELIVERY_GO_ORIGIN || previewOrigin;
    const secret = process.env.GREDICE_DELIVERY_GO_SECRET;
    if (
        process.env.GREDICE_DELIVERY_GO !== '1' ||
        !origin ||
        !secret ||
        secret.length < 32
    ) {
        return null;
    }
    const base = URL.parse(origin);
    if (
        !base ||
        base.username ||
        base.password ||
        base.pathname !== '/' ||
        base.search ||
        base.hash ||
        (base.protocol !== 'https:' &&
            !(
                base.protocol === 'http:' &&
                ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)
            ))
    ) {
        return null;
    }
    return {
        secret,
        url: new URL('/api/internal/route-graph', base),
        samePreview: base.origin === previewOrigin,
    };
}

export async function tryGoDeliveryRouteGraph(
    input: SolveDeliveryRouteGraphInput,
): Promise<DeliveryRouteGraphPlan | null> {
    const config = workerConfig();
    if (!config) return null;

    // Validation errors belong to the existing planner and retain its details.
    const prepared = prepareDeliveryRouteGraphSearch(input);
    if (!prepared) return null;
    const { search, replay, diagnostic } = prepared;
    let result: unknown;
    try {
        const headers = new Headers({
            Authorization: `Bearer ${config.secret}`,
            'Content-Type': 'application/json',
        });
        if (config.samePreview) {
            try {
                headers.set(
                    'x-vercel-trusted-oidc-idp-token',
                    getVercelOidcTokenSync(),
                );
            } catch {
                // Preview deployments may have no OIDC token or protection.
            }
        }
        const response = await fetch(config.url, {
            method: 'POST',
            headers,
            body: JSON.stringify(search),
            cache: 'no-store',
            redirect: 'error',
            signal: AbortSignal.timeout(2_200),
        });
        if (response.ok) result = await response.json();
    } catch {
        // Fall back to the existing solver for transport failures.
    }
    if (!result || typeof result !== 'object' || !('status' in result))
        return null;

    if (
        result.status === 'ordered' &&
        'order' in result &&
        Array.isArray(result.order)
    ) {
        try {
            return replay(result.order);
        } catch {
            // Validate native order against the original nodes and matrix.
            return null;
        }
    }

    const error = diagnostic(
        result.status,
        'nodeIndex' in result ? result.nodeIndex : undefined,
    );
    if (error) throw error;
    return null;
}

export async function solveDeliveryRouteGraphWithEngine(
    input: SolveDeliveryRouteGraphInput,
): Promise<{ engine: 'go' | 'typescript'; plan: DeliveryRouteGraphPlan }> {
    const count = input.nodes.length;
    const possibleDirectedLegs = count * (count - 1);
    if (
        count >= minimumNativeRouteGraphNodes &&
        input.legs.length >=
            possibleDirectedLegs * minimumNativeRouteGraphDensity &&
        (count >= minimumNativeRouteGraphWithWindowsNodes ||
            (input.legs.length === possibleDirectedLegs &&
                input.nodes.every(
                    (node) => !node.windowStartAt && !node.windowEndAt,
                )))
    ) {
        const plan = await tryGoDeliveryRouteGraph(input);
        if (plan) return { engine: 'go', plan };
    }
    return { engine: 'typescript', plan: solveDeliveryRouteGraph(input) };
}

export async function solveDeliveryRouteGraphWithGo(
    input: SolveDeliveryRouteGraphInput,
    flow?: 'preflight' | 'reroute',
) {
    const start =
        flow && deliveryProductionVerificationToken()
            ? performance.now()
            : undefined;
    const { engine, plan } = await solveDeliveryRouteGraphWithEngine(input);
    if (start !== undefined && engine === 'go') {
        console.info('Delivery route graph solved with Go', {
            flow,
            nodes: input.nodes.length,
            durationMs: Math.round(performance.now() - start),
        });
    }
    return plan;
}
