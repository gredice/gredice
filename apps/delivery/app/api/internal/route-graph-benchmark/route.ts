import { createHash, timingSafeEqual } from 'node:crypto';
import { solveDeliveryRouteGraph } from '../../../../lib/deliveryRouteGraph';
import { deliveryRouteGraphBenchmarkFixture } from '../../../../lib/deliveryRouteGraphBenchmarkFixture';
import { tryGoDeliveryRouteGraph } from '../../../../lib/deliveryRouteGraphGo';

const benchmarkSizes = [8, 12, 16, 20, 27, 28];
const noCache = { 'Cache-Control': 'no-store' };

export async function GET(request: Request) {
    const secret = process.env.GREDICE_DELIVERY_GO_SECRET;
    if (
        process.env.VERCEL_ENV !== 'preview' ||
        process.env.GREDICE_DELIVERY_GO !== '1' ||
        !secret ||
        secret.length < 32
    ) {
        return new Response(null, { status: 404, headers: noCache });
    }
    const received = Buffer.from(request.headers.get('Authorization') ?? '');
    const expected = Buffer.from(`Bearer ${secret}`);
    if (
        received.length !== expected.length ||
        !timingSafeEqual(received, expected)
    ) {
        return new Response(null, { status: 401, headers: noCache });
    }

    const { searchParams } = new URL(request.url);
    const engine = searchParams.get('engine');
    const nodes = Number(searchParams.get('nodes'));
    const shape = searchParams.get('shape');
    if (
        (engine !== 'typescript' && engine !== 'go') ||
        !benchmarkSizes.includes(nodes) ||
        (shape !== 'dense' && shape !== 'sparse-windows')
    ) {
        return new Response(null, { status: 400, headers: noCache });
    }

    const input = deliveryRouteGraphBenchmarkFixture(
        nodes,
        shape === 'sparse-windows',
    );
    const start = performance.now();
    const plan =
        engine === 'go'
            ? await tryGoDeliveryRouteGraph(input)
            : solveDeliveryRouteGraph(input);
    const runtimeMs = performance.now() - start;
    if (!plan) {
        return new Response(null, { status: 503, headers: noCache });
    }

    const digest = createHash('sha256')
        .update(JSON.stringify(plan))
        .digest('hex');
    return Response.json(
        { engine, nodes, shape, runtimeMs, digest },
        {
            headers: {
                ...noCache,
                'Server-Timing': `route-graph;dur=${runtimeMs.toFixed(2)}`,
            },
        },
    );
}
