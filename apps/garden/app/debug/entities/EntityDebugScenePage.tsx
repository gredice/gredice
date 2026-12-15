'use client';

import { getLocalSandboxBlockData } from '@gredice/game/sandbox-blocks';
import { Button } from '@gredice/ui/Button';
import { IconButton } from '@gredice/ui/IconButton';
import { LayoutGrid, Left, Navigate } from '@gredice/ui/icons';
import { SelectItems } from '@gredice/ui/SelectItems';
import { UierReviewButton } from '@gredice/ui/UierReview';
import { useRouter, useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { DebugScenePage } from '../DebugScenePage';
import { SandboxDebugActions } from '../sandbox/SandboxDebugActions';

// Use the grid's order and its localized labels without loading the scene bundle.
const blocks = getLocalSandboxBlockData().map(({ information }) => ({
    value: information.name,
    title: information.label,
    label: (
        <span className="inline-block max-w-full align-middle leading-tight [overflow-wrap:anywhere]">
            {information.name}
        </span>
    ),
}));
const gridTitle = 'Svi blokovi';
const gridPath = '/debug/entities';
const options = [{ value: '', label: gridTitle }, ...blocks];

export function EntityDebugScenePage({
    children,
    entityName,
    storageKey,
}: {
    children: ReactNode;
    entityName?: string;
    storageKey: string;
}) {
    const router = useRouter();
    const search = useSearchParams();
    // Carry preview settings, never one-time toolbar codes or comment links.
    const params = new URLSearchParams();
    for (const key of ['date', 'rotation', 'variant', 'review']) {
        const value = search.get(key);
        if (value !== null) params.set(key, value);
    }
    const suffix: '' | `?${string}` = params.size ? `?${params}` : '';
    const href = (name: string): `${typeof gridPath}/${string}` =>
        `${gridPath}/${encodeURIComponent(name)}${suffix}`;
    const index = blocks.findIndex((block) => block.value === entityName);
    const previous = blocks[index > 0 ? index - 1 : blocks.length - 1].value;
    const next = blocks[(index + 1) % blocks.length].value;

    return (
        <DebugScenePage
            title={entityName ?? gridTitle}
            titleControl={
                <nav
                    aria-label="Pregled blokova"
                    className="flex items-center gap-1"
                >
                    <IconButton
                        aria-label="Prethodni blok"
                        title={`Prethodni blok · ${previous}`}
                        className="size-9 shrink-0"
                        href={href(previous)}
                    >
                        <Left className="size-5" />
                    </IconButton>
                    <SelectItems
                        className="min-w-0 flex-1 sm:max-w-xs [&>button]:h-9 [&>button]:py-0 [&>button]:font-semibold max-md:[&>button]:text-xs"
                        items={options}
                        placeholder="Odaberi blok"
                        searchPlaceholder="Pretraži blokove"
                        title={entityName ?? gridTitle}
                        value={entityName ?? ''}
                        onValueChange={(name) => {
                            if (name !== (entityName ?? '')) {
                                router.push(
                                    name ? href(name) : `${gridPath}${suffix}`,
                                );
                            }
                        }}
                    />
                    <IconButton
                        aria-label="Sljedeći blok"
                        title={`Sljedeći blok · ${next}`}
                        className="size-9 shrink-0"
                        href={href(next)}
                    >
                        <Navigate className="size-5" />
                    </IconButton>
                    {index >= 0 && (
                        <span className="ml-1 hidden shrink-0 text-xs tabular-nums text-muted-foreground lg:block">
                            {index + 1} / {blocks.length}
                        </span>
                    )}
                </nav>
            }
            actions={
                <>
                    <UierReviewButton
                        className="size-9 rounded-lg aria-pressed:bg-brand aria-pressed:text-white dark:aria-pressed:text-black"
                        label="Povratne informacije (UIer)"
                    />
                    {entityName && (
                        <Button
                            className="h-9 rounded-lg px-3 sm:max-lg:w-9 sm:max-lg:px-0"
                            href={gridPath + suffix}
                            variant="outlined"
                            title={gridTitle}
                            startDecorator={<LayoutGrid className="size-4" />}
                        >
                            <span className="sm:max-lg:sr-only">
                                {gridTitle}
                            </span>
                        </Button>
                    )}
                    <SandboxDebugActions compactReset storageKey={storageKey} />
                </>
            }
        >
            {children}
        </DebugScenePage>
    );
}
