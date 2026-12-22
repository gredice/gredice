import { auth } from '../../../lib/auth/auth';
import { LogoutForm } from './LogoutForm';

export default async function LogoutPage() {
    await auth(['admin']);
    return <LogoutForm />;
}
