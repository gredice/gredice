import type { Metadata } from 'next';
import { DeleteAccountCard } from './DeleteAccountCard';

export const metadata: Metadata = {
    title: 'Brisanje računa | Gredice',
    referrer: 'no-referrer',
    robots: { index: false, follow: false },
};

export default function AccountDeleteConfirmPage() {
    return (
        <main className="flex min-h-dvh items-center justify-center px-4 py-6">
            <DeleteAccountCard />
        </main>
    );
}
