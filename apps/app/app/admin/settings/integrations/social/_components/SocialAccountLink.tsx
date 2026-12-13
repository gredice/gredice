import type { SelectSocialAccount } from '@gredice/storage';
import { Chip } from '@gredice/ui/Chip';
import { Navigate } from '@gredice/ui/icons';
import { Link } from '@gredice/ui/Link';
import { KnownPages } from '../../../../../../src/KnownPages';

export const socialAccountStatuses = {
    active: { label: 'Aktivan', color: 'success' },
    needs_reauth: { label: 'Treba prijavu', color: 'warning' },
    disabled: { label: 'Onemogućen', color: 'neutral' },
} as const;

export type SocialAccountSummary = Pick<
    SelectSocialAccount,
    'id' | 'provider' | 'providerAccountKey' | 'label' | 'status'
>;

export function SocialAccountLink({
    account,
}: {
    account: SocialAccountSummary;
}) {
    const status = socialAccountStatuses[account.status];
    return (
        <Link
            href={KnownPages.SocialIntegrationAccount(
                account.provider,
                account.id,
            )}
            className="flex items-center gap-2 px-4 py-3 hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
            <span className="min-w-0 flex-1 text-sm wrap-anywhere">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="min-w-0 font-medium">
                        <span className="sr-only">Uredi račun </span>
                        {account.label}
                    </span>
                    <Chip color={status.color} size="sm" variant="soft">
                        {status.label}
                    </Chip>
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                    {account.providerAccountKey}
                </span>
            </span>
            <Navigate
                aria-hidden
                className="size-4 shrink-0 text-muted-foreground"
            />
        </Link>
    );
}
