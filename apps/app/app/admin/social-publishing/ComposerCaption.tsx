import { Button } from '@gredice/ui/Button';
import { Edit, Layers } from '@gredice/ui/icons';
import type { ResolvedChannel } from './composerModel';
import { PublishingProviderIcon } from './PublishingProviderIcon';
import { storyTextLimit } from './socialFrame';

export function ComposerCaption({
    current,
    story,
    shared,
    custom,
    canCustomize,
    disabled,
    onCustomize,
    onChange,
}: {
    current?: ResolvedChannel;
    story: boolean;
    shared: string;
    custom?: string;
    canCustomize: boolean;
    disabled: boolean;
    onCustomize: (value?: string) => void;
    onChange: (value: string) => void;
}) {
    const customized = custom !== undefined;
    const caption = custom ?? shared;
    return (
        <>
            {current && (canCustomize || customized) && (
                <div className="flex flex-wrap items-center justify-between gap-1 px-3 pt-2">
                    <span className="flex items-center gap-1.5 text-xs font-medium">
                        {customized ? (
                            <PublishingProviderIcon
                                provider={current.channel.provider}
                                className="size-4"
                            />
                        ) : (
                            <Layers aria-hidden className="size-4" />
                        )}
                        {customized
                            ? `Tekst za ${current.label}`
                            : 'Zajednički tekst'}
                    </span>
                    <Button
                        type="button"
                        variant="plain"
                        size="xs"
                        className="text-brand"
                        disabled={disabled}
                        startDecorator={
                            <Edit aria-hidden className="size-3.5" />
                        }
                        onClick={() =>
                            onCustomize(customized ? undefined : shared)
                        }
                    >
                        {customized
                            ? 'Vrati zajednički tekst'
                            : `Prilagodi za ${current.label}`}
                    </Button>
                </div>
            )}
            <textarea
                aria-label={story ? 'Sadržaj Storyja' : 'Sadržaj objave'}
                value={caption}
                onChange={(event) =>
                    (customized ? onCustomize : onChange)(event.target.value)
                }
                rows={story ? 3 : 5}
                maxLength={story ? storyTextLimit : 40000}
                placeholder={
                    story
                        ? 'Dodaj tekst na sliku ili video…'
                        : 'Što želiš podijeliti?'
                }
                className="block w-full resize-y bg-transparent p-4 text-sm outline-none placeholder:text-muted-foreground"
            />
            <div className="flex items-center justify-between gap-2 px-4 pb-2 text-xs text-muted-foreground">
                <span>
                    {story
                        ? 'Tekst postaje dio slike ili videa.'
                        : canCustomize && 'Zajednički mediji'}
                </span>
                <span className="shrink-0 tabular-nums">
                    {story
                        ? `${caption.length} / ${storyTextLimit}`
                        : `${Array.from(caption).length} znakova`}
                </span>
            </div>
        </>
    );
}
