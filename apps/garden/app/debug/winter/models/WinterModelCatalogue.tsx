'use client';

import { getBlockImageUrl } from '@gredice/js/blocks';
import { slugify } from '@gredice/js/slug';
import {
    winterAnimalNames,
    winterCollection,
    winterTerrainNames,
} from '@gredice/js/winterCollection';
import { Button } from '@gredice/ui/Button';
import { IconButton } from '@gredice/ui/IconButton';
import { Input } from '@gredice/ui/Input';
import { ArrowRight, Reset, Search } from '@gredice/ui/icons';
import { Link } from '@gredice/ui/Link';
import Image from 'next/image';
import { useState } from 'react';

const categories = ['Sve', 'Ukrasi', 'Blokovi', 'Životinje'];
const animals = new Set<string>(winterAnimalNames);
const blocks = new Set([
    ...winterTerrainNames,
    'WinterIceBricks',
    'WinterHollowTree',
]);
const models = winterCollection.map(({ name, information }) => ({
    name,
    label: information.label,
    category: animals.has(name)
        ? 'Životinje'
        : blocks.has(name)
          ? 'Blokovi'
          : 'Ukrasi',
    search: slugify(`${information.label} ${name}`),
}));

export function WinterModelCatalogue() {
    const [category, setCategory] = useState('Sve');
    const [search, setSearch] = useState('');
    const [rotations, setRotations] = useState<Record<string, number>>({});
    const query = slugify(search);
    const visible = models.filter(
        (model) =>
            (category === 'Sve' || model.category === category) &&
            model.search.includes(query),
    );

    return (
        <>
            <div className="my-5 flex flex-wrap items-center gap-3">
                <div className="w-full sm:w-72">
                    <Input
                        type="search"
                        aria-label="Pretraži modele"
                        placeholder="Pretraži modele…"
                        value={search}
                        onChange={(event) =>
                            setSearch(event.currentTarget.value)
                        }
                        fullWidth
                        className="rounded-lg bg-card"
                        startDecorator={
                            <Search
                                aria-hidden
                                className="ml-3 size-4 shrink-0"
                            />
                        }
                    />
                </div>
                <fieldset className="flex flex-wrap gap-1">
                    <legend className="sr-only">Vrsta modela</legend>
                    {categories.map((choice) => (
                        <Button
                            key={choice}
                            variant={choice === category ? 'solid' : 'plain'}
                            color="brand"
                            aria-pressed={choice === category}
                            className="rounded-lg px-2 text-xs sm:px-3 sm:text-sm"
                            onClick={() => setCategory(choice)}
                        >
                            {choice}
                        </Button>
                    ))}
                </fieldset>
                <span
                    aria-live="polite"
                    className="text-sm text-foreground/70 sm:ml-auto"
                >
                    Prikazano {visible.length} od {models.length}
                </span>
            </div>
            {visible.length === 0 && (
                <div className="rounded-2xl border bg-card p-6 text-center">
                    <p className="mb-3">Nema modela za odabranu pretragu.</p>
                    <Button
                        color="brand"
                        variant="outlined"
                        onClick={() => {
                            setCategory('Sve');
                            setSearch('');
                        }}
                    >
                        Prikaži sve modele
                    </Button>
                </div>
            )}
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {visible.map(({ name, label }) => {
                    const rotation = rotations[name] ?? 0;
                    const src = getBlockImageUrl(`${name}_${rotation + 1}`, {
                        baseUrl: '/assets/blocks/top-down',
                    });
                    return (
                        <li
                            key={name}
                            className="relative flex overflow-hidden rounded-2xl border bg-card shadow-xs"
                        >
                            <Link
                                href={`/debug/winter/models/${name}?rotation=${rotation}`}
                                prefetch={false}
                                className="group flex w-full flex-col rounded-2xl hover:bg-brand/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
                            >
                                <span className="relative block h-32 bg-sky-100/60 dark:bg-sky-900/30 sm:h-40">
                                    {src && (
                                        <Image
                                            src={src}
                                            alt=""
                                            fill
                                            unoptimized
                                            className="object-contain p-4"
                                        />
                                    )}
                                </span>
                                <span className="flex-1 px-3 pt-3 text-sm font-semibold leading-snug sm:text-base">
                                    {label}
                                </span>
                                <span className="flex min-h-11 items-center gap-1 pl-3 pr-11 text-xs font-semibold text-brand group-hover:underline">
                                    Otvori u vrtu{' '}
                                    <ArrowRight
                                        aria-hidden
                                        className="hidden size-3 min-[360px]:block"
                                    />
                                </span>
                            </Link>
                            <IconButton
                                title={`Okreni model – ${label} (${rotation * 90}°)`}
                                variant="outlined"
                                className="absolute right-1 bottom-1 size-9 rounded-full bg-card"
                                onClick={() =>
                                    setRotations((current) => ({
                                        ...current,
                                        [name]: ((current[name] ?? 0) + 1) % 4,
                                    }))
                                }
                            >
                                <Reset aria-hidden className="size-4" />
                            </IconButton>
                        </li>
                    );
                })}
            </ul>
        </>
    );
}
