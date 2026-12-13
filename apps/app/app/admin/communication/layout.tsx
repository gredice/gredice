import type { ReactNode } from 'react';
import { auth } from '../../../lib/auth/auth';
import { EmailDraftBoundary } from './EmailDraftBoundary';

export default async function CommunicationLayout({
    children,
}: {
    children: ReactNode;
}) {
    const { user } = await auth(['admin']);
    return <EmailDraftBoundary key={user.id}>{children}</EmailDraftBoundary>;
}
