import { z } from 'zod';
import type { SelectUserLogin } from '../schema';

const verifiedLogin = z.looseObject({
    isVerified: z.literal(true),
    verifiedEmail: z.string().optional(),
});

export function readVerifiedLoginData(loginData: string) {
    try {
        return verifiedLogin.safeParse(JSON.parse(loginData)).data;
    } catch {
        return undefined;
    }
}

// A profile address or OAuth subject by itself cannot establish ownership
// of a mailbox. The password login ID is the address verified by our link.
export function verifiedLoginEmail(
    login: Pick<SelectUserLogin, 'loginId' | 'loginType' | 'loginData'>,
) {
    const data = readVerifiedLoginData(login.loginData);
    if (!data) return;
    const address =
        login.loginType === 'password'
            ? login.loginId
            : login.loginType === 'google' || login.loginType === 'facebook'
              ? data.verifiedEmail
              : undefined;
    return z.email().safeParse(address?.trim().toLowerCase()).data;
}
