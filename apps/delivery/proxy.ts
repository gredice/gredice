import { badRequest } from '@gredice/js/http';

// Keep valid requests out of Proxy. Vercel handles the raw path before Next.
export const config = { matcher: '/(.*%5[cC].*)' };

export default function proxy() {
    return badRequest();
}
