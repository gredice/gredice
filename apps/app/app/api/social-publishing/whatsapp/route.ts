import { createHmac, timingSafeEqual } from 'node:crypto';
import { recordWhatsAppReceipt } from '@gredice/storage';
import { revalidateSocialPublishing } from '../../../../lib/revalidation/socialPublishing';
import {
    getArray,
    getNestedString,
    getRecord,
    getString,
} from '../../../../src/social/providers/http';

function same(left: string, right: string) {
    const a = Buffer.from(left);
    const b = Buffer.from(right);
    return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: Request) {
    const verify =
        process.env.SOCIAL_PROVIDER_WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim();
    const params = new URL(request.url).searchParams;
    const challenge = params.get('hub.challenge');
    if (
        !verify ||
        !challenge ||
        params.get('hub.mode') !== 'subscribe' ||
        !same(verify, params.get('hub.verify_token') ?? '')
    )
        return new Response(null, { status: 403 });
    return new Response(challenge, {
        headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain' },
    });
}

export async function POST(request: Request) {
    const secret = process.env.SOCIAL_PROVIDER_WHATSAPP_APP_SECRET?.trim();
    const signature = request.headers.get('x-hub-signature-256');
    if (!secret || !signature || !/^sha256=[a-f0-9]{64}$/.test(signature))
        return new Response(null, { status: 403 });
    const bytes = Buffer.from(await request.arrayBuffer());
    if (bytes.length > 1_048_576) return new Response(null, { status: 413 });
    const digest = createHmac('sha256', secret).update(bytes).digest('hex');
    if (!same(signature, `sha256=${digest}`))
        return new Response(null, { status: 403 });
    let body: unknown;
    try {
        body = JSON.parse(bytes.toString('utf8'));
    } catch {
        return new Response(null, { status: 400 });
    }
    if (getString(body, 'object') !== 'whatsapp_business_account')
        return new Response(null, { status: 400 });
    let changed = false;
    let deferred = false;
    for (const entry of getArray(body, 'entry')) {
        for (const change of getArray(entry, 'changes')) {
            if (getString(change, 'field') !== 'messages') continue;
            const value = getRecord(change, 'value');
            const phoneNumberId = getNestedString(
                value,
                'metadata',
                'phone_number_id',
            );
            if (!phoneNumberId || !/^\d+$/.test(phoneNumberId)) continue;
            for (const receipt of getArray(value, 'statuses')) {
                const status = getString(receipt, 'status');
                if (
                    status !== 'delivered' &&
                    status !== 'read' &&
                    status !== 'failed'
                )
                    continue;
                const id = getString(receipt, 'id');
                const recipient = getString(receipt, 'recipient_id');
                const timestamp = getString(receipt, 'timestamp');
                if (
                    !id ||
                    !recipient ||
                    !timestamp ||
                    !/^\d{10}$/.test(timestamp)
                )
                    continue;
                const updated = await recordWhatsAppReceipt({
                    id,
                    phoneNumberId,
                    recipient,
                    delivered: status !== 'failed',
                    time: new Date(Number(timestamp) * 1000),
                });
                changed ||= updated === 'applied';
                deferred ||= updated === 'deferred';
            }
        }
    }
    if (changed) revalidateSocialPublishing();
    // Meta can redeliver the whole signed batch. Already applied receipts
    // are idempotent and no callback invokes the publishing queue.
    return new Response(null, { status: deferred ? 503 : 200 });
}
