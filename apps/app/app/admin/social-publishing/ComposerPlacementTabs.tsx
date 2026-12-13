import { cx } from '@gredice/ui/utils';
import type { PostPlacement } from '../../../src/social/publishingFormats';
import type { ResolvedChannel } from './composerModel';
import { storyDestination } from './composerPlacements';
import { publishingFormatIcons } from './PublishingFormatPicker';

export function ComposerPlacementTabs({
    channels,
    feeds,
    stories,
    placement,
    both,
    retrying,
    disabled,
    preview,
    onSelect,
}: {
    channels: ResolvedChannel[];
    feeds: number;
    stories: number;
    placement: PostPlacement;
    both: boolean;
    retrying: boolean;
    disabled: boolean;
    preview: boolean;
    onSelect: (placement: PostPlacement) => void;
}) {
    const skipped = channels.filter(
        ({ channel }) =>
            !storyDestination(channel) || (both && channel.format === 'feed'),
    );
    const excluded = Array.from(
        new Set(skipped.map((item) => item.label)),
    ).join(', ');
    const facebook = skipped.some(
        (item) =>
            item.channel.provider === 'facebook' &&
            !storyDestination(item.channel),
    );
    const choices = [
        { value: 'feed', label: 'Uredi objavu', count: feeds },
        { value: 'story', label: 'Uredi Story', count: stories },
    ] as const;
    return (
        <div className="space-y-2">
            <p
                className={cx(
                    'text-xs leading-relaxed text-muted-foreground',
                    preview && 'hidden min-[900px]:block',
                )}
                aria-live="polite"
            >
                {retrying ? (
                    'Ponovno slanje uključuje samo neuspjele objave.'
                ) : !stories ? (
                    'Za Story odaberi Instagram ili Facebook povezan putem Buffera.'
                ) : !excluded ? (
                    'Story je vidljiv 24 sata od objave.'
                ) : (
                    <>
                        {both ? 'Samo objava' : 'Bez Storyja'} · {excluded}
                        {facebook &&
                            '. Za Facebook Story poveži račun putem Buffera.'}
                    </>
                )}
            </p>
            {both && !!stories && !!feeds && (
                <fieldset
                    className="flex items-center gap-4 border-b"
                    aria-label="Uređivanje i pregled"
                >
                    {choices.map(({ value, label, count }) => {
                        const Icon = publishingFormatIcons[value];
                        return (
                            <button
                                key={value}
                                type="button"
                                disabled={disabled}
                                aria-pressed={placement === value}
                                onClick={() => onSelect(value)}
                                className={cx(
                                    'flex items-center gap-1.5 border-b-2 py-2 text-sm font-medium',
                                    placement === value
                                        ? 'border-brand text-brand'
                                        : 'border-transparent text-muted-foreground hover:text-foreground',
                                )}
                            >
                                <Icon className="size-4" aria-hidden />
                                {label}
                                <span className="rounded-full bg-muted px-1.5 text-xs tabular-nums text-foreground">
                                    {count}
                                </span>
                            </button>
                        );
                    })}
                </fieldset>
            )}
        </div>
    );
}
