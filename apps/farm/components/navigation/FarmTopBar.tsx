import { Down } from '@gredice/ui/icons';
import Image from 'next/image';
import Link from 'next/link';
import { OperationCompletionSyncButton } from '../offline/OperationCompletionSyncButton';
import { FarmProfileLink } from './FarmProfileLink';

export function FarmTopBar() {
    return (
        <header className="mx-auto flex min-h-14 w-full max-w-5xl items-center gap-1 pl-4 pr-2 max-[359px]:pl-3 max-[359px]:pr-1 min-[960px]:mt-3 min-[960px]:min-h-16">
            <Link
                href="/more"
                aria-label="Farma – izbornik"
                data-farm-analytics="navigation"
                data-farm-navigation-destination="more"
                data-farm-navigation-source="top_bar"
                className="mr-auto flex min-h-11 items-center gap-2 font-semibold tracking-tight hover:text-primary"
            >
                <Image
                    unoptimized
                    src="/web-app-manifest-192x192.png"
                    width={30}
                    height={30}
                    alt=""
                    className="rounded-md min-[960px]:hidden"
                />
                Farma{' '}
                <Down aria-hidden className="size-3.5 text-muted-foreground" />
            </Link>
            <OperationCompletionSyncButton />
            <FarmProfileLink />
        </header>
    );
}
