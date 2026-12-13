import { winterGardens } from '@gredice/game';
import { winterCollection } from '@gredice/js/winterCollection';
import { Button } from '@gredice/ui/Button';
import { DebugPage } from '@gredice/ui/DebugPage';
import { ArrowRight, LayoutGrid } from '@gredice/ui/icons';
import { Link } from '@gredice/ui/Link';
import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import { winterScenes } from './winterScenes';

const gardens = winterGardens.toSorted(
    (a, b) => Number(b.id === 'lake') - Number(a.id === 'lake'),
);

export default function WinterGardensPage() {
    return (
        <DebugPage appName="Vrt" activePage="overview">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                        Zimski vrtovi
                    </h1>
                    <p className="mt-1 max-w-2xl text-sm text-foreground/75">
                        Uređuj vrt, prošetaj i promijeni vrijeme. Svaki vrt čuva
                        svoje promjene u ovom pregledniku.
                    </p>
                </div>
                <Button
                    href="/debug/winter/models"
                    color="brand"
                    variant="outlined"
                    startDecorator={
                        <LayoutGrid aria-hidden className="size-4" />
                    }
                >
                    Zimski modeli ({winterCollection.length})
                </Button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {gardens.map(({ id, label }) => {
                    const lake = id === 'lake';
                    return (
                        <Link
                            key={id}
                            href={`/debug/winter/${id}`}
                            prefetch={false}
                            className={cx(
                                'group flex flex-col overflow-hidden rounded-2xl border bg-card shadow-xs transition-colors hover:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                                lake && 'col-span-full sm:grid sm:grid-cols-2',
                            )}
                        >
                            <Image
                                src={`/assets/arrangements/winter/${id}.webp`}
                                alt=""
                                width={680}
                                height={520}
                                unoptimized
                                loading={lake ? 'eager' : 'lazy'}
                                className={cx(
                                    'aspect-[17/13] w-full object-cover',
                                    lake && 'sm:aspect-[17/10] sm:h-full',
                                )}
                            />
                            <div
                                className={cx(
                                    'flex flex-1 flex-col items-start p-5',
                                    lake && 'sm:justify-center sm:p-8',
                                )}
                            >
                                <h2
                                    className={cx(
                                        'text-lg font-bold tracking-tight',
                                        lake && 'sm:text-2xl',
                                    )}
                                >
                                    {label}
                                </h2>
                                <p className="mt-1 text-sm leading-relaxed text-foreground/75">
                                    {winterScenes[id].hint}
                                </p>
                                <span
                                    className={cx(
                                        'flex items-center gap-1.5 pt-4 text-sm font-semibold text-brand group-hover:underline',
                                        !lake && 'mt-auto',
                                    )}
                                >
                                    {lake ? 'Otvori jezero' : 'Otvori vrt'}{' '}
                                    <ArrowRight
                                        aria-hidden
                                        className="size-4"
                                    />
                                </span>
                            </div>
                        </Link>
                    );
                })}
            </div>
        </DebugPage>
    );
}
