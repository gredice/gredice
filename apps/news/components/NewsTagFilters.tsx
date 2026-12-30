'use client';

import { Down } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import { NewsLink } from './NewsLink';

function selectTopic(tag: string) {
    // All weeks are already present. Keep the URL shareable without reloading them.
    const query = tag ? `?tag=${encodeURIComponent(tag)}` : '';
    if (window.location.search !== query) {
        window.history.pushState(null, '', window.location.pathname + query);
    }
}

const filterStyle =
    'inline-flex min-h-11 max-w-full items-center rounded-full border py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';
const activeStyle = 'border-brand bg-brand text-brand-foreground';
const inactiveStyle =
    'border-tertiary bg-card text-foreground hover:border-brand/40 hover:bg-brand/10';

export function NewsTagFilters({
    activeTag,
    dropdownTags,
    primaryTags,
}: {
    activeTag?: string;
    dropdownTags: string[];
    primaryTags: string[];
}) {
    const selected =
        activeTag && dropdownTags.includes(activeTag) ? activeTag : '';

    return (
        <nav
            aria-label="Teme tjednih pregleda"
            className="flex min-w-0 flex-wrap items-center gap-2"
        >
            {['', ...primaryTags].map((tag) => {
                const active = tag === (activeTag ?? '');
                return (
                    <NewsLink
                        key={tag}
                        aria-current={active ? 'page' : undefined}
                        className={cx(
                            filterStyle,
                            active ? activeStyle : inactiveStyle,
                            'break-words px-2 min-[375px]:px-3 sm:px-4',
                        )}
                        href={
                            tag
                                ? `/sto-je-novo?tag=${encodeURIComponent(tag)}`
                                : '/sto-je-novo'
                        }
                        onNavigate={(event) => {
                            event.preventDefault();
                            selectTopic(tag);
                        }}
                    >
                        {tag || 'Sve'}
                    </NewsLink>
                );
            })}
            {dropdownTags.length > 0 && (
                <div
                    className={cx(
                        'relative min-w-0 max-w-full',
                        !selected && 'w-32 sm:w-36',
                    )}
                >
                    <select
                        aria-label="Ostale teme"
                        className={cx(
                            filterStyle,
                            'block w-full cursor-pointer appearance-none truncate pr-7 pl-2 sm:pr-9 sm:pl-4',
                            selected ? activeStyle : inactiveStyle,
                        )}
                        onChange={(event) =>
                            selectTopic(event.currentTarget.value)
                        }
                        value={selected}
                    >
                        <option value="">Ostale teme</option>
                        {dropdownTags.map((tag) => (
                            <option key={tag} value={tag}>
                                {tag}
                            </option>
                        ))}
                    </select>
                    <Down
                        aria-hidden
                        className={cx(
                            'pointer-events-none absolute top-1/2 right-2 size-4 -translate-y-1/2 sm:right-3',
                            selected && 'text-brand-foreground',
                        )}
                    />
                </div>
            )}
        </nav>
    );
}
