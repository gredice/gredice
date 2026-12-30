import { sendEmailVerify, sendResetPassword } from '../email/transactional';
import { createAccountEmailJwt } from './auth';

export async function sendEmailVerification(email: string, userId: string) {
    const jwt = await createAccountEmailJwt(userId, email, 'email_verify');
    const url = `https://vrt.gredice.com/prijava/potvrda-emaila#token=${jwt}`;

    await sendEmailVerify(
        email,
        {
            email,
            confirmLink: url,
        },
        userId,
    );
}

export async function sendChangePassword(email: string, userId: string) {
    const jwt = await createAccountEmailJwt(userId, email, 'password_reset');
    const url = `https://vrt.gredice.com/prijava/promjena-zaporke#token=${jwt}`;

    await sendResetPassword(
        email,
        {
            email,
            confirmLink: url,
        },
        userId,
    );
}
