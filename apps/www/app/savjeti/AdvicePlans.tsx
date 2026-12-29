import { ArrowRight } from '@gredice/ui/icons';
import { Link } from '@gredice/ui/Link';
import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import companions from '../../assets/CompanionPlanting.webp';
import firstBed from '../../assets/RaisedBedMaintenance.webp';
import { KnownPages } from '../../src/KnownPages';

const plans = [
    {
        title: 'Vodič za prvu gredicu',
        description: 'Složi plan sadnje u aplikaciji i popuni slobodna polja.',
        href: KnownPages.FirstRaisedBedGuide,
        action: 'Otvori vodič',
        image: firstBed,
        background: 'bg-amber-50 dark:bg-amber-950/60 border-b-amber-400',
    },
    {
        title: 'Biljni susjedi',
        description: 'Provjeri koje biljke možeš posaditi jednu uz drugu.',
        href: KnownPages.CompanionPlanting,
        action: 'Provjeri susjede',
        image: companions,
        background: 'bg-emerald-50 dark:bg-emerald-950/60 border-b-emerald-500',
    },
];

export function AdvicePlans() {
    return (
        <div className="grid gap-5 lg:grid-cols-2">
            {plans.map((plan) => (
                <Link
                    key={plan.href}
                    href={plan.href}
                    prefetch={false}
                    className={cx(
                        'group flex items-center gap-3 rounded-3xl border border-tertiary border-b-4 p-5 focus-visible:ring-2 focus-visible:ring-ring sm:gap-6 sm:p-8',
                        plan.background,
                    )}
                >
                    <span className="flex min-w-0 flex-1 flex-col items-start gap-3">
                        <span className="text-xl font-semibold text-balance sm:text-2xl">
                            {plan.title}
                        </span>
                        <span className="text-pretty text-secondary-foreground">
                            {plan.description}
                        </span>
                        <span className="mt-2 inline-flex items-center gap-2 font-semibold underline-offset-4 group-hover:underline">
                            {plan.action}
                            <ArrowRight
                                aria-hidden
                                className="size-4 shrink-0"
                            />
                        </span>
                    </span>
                    <Image
                        src={plan.image}
                        alt=""
                        sizes="(min-width: 640px) 192px, 30vw"
                        className="h-auto w-1/3 max-w-48 object-contain motion-safe:transition-transform motion-safe:group-hover:scale-105"
                    />
                </Link>
            ))}
        </div>
    );
}
