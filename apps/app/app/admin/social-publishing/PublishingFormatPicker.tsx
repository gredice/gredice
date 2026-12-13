import { ButtonGroup } from '@gredice/ui/ButtonGroup';
import { Layers, LayoutGrid, Timer } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import {
    type PublishingFormat,
    publishingFormatLabels,
} from '../../../src/social/publishingFormats';

export const publishingFormatIcons = {
    feed: LayoutGrid,
    story: Timer,
    both: Layers,
};

const formats: PublishingFormat[] = ['feed', 'story', 'both'];
export const publishingFormatOptions = formats.map((value) => ({
    value,
    label: publishingFormatLabels[value],
}));

export function PublishingFormatPicker({
    value,
    onChange,
    disabled,
    storyDisabled,
}: {
    value: PublishingFormat;
    onChange: (value: PublishingFormat) => void;
    disabled?: boolean;
    storyDisabled?: boolean;
}) {
    return (
        <ButtonGroup
            legend="Format objave"
            disabled={disabled}
            className="flex h-11 w-full min-w-0 gap-1 rounded-xl border-0 bg-muted p-1"
        >
            {publishingFormatOptions.map(({ value: option, label }) => {
                const Icon = publishingFormatIcons[option];
                return (
                    <button
                        key={option}
                        type="button"
                        aria-pressed={value === option}
                        disabled={storyDisabled && option !== 'feed'}
                        onClick={() => onChange(option)}
                        className={cx(
                            'flex h-full min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg text-sm font-medium outline-offset-2 transition-colors disabled:opacity-50',
                            value === option
                                ? 'bg-background text-foreground shadow-sm ring-1 ring-border'
                                : 'text-muted-foreground enabled:hover:text-foreground',
                        )}
                    >
                        <Icon
                            aria-hidden
                            className={cx(
                                'size-4',
                                value === option && 'text-brand',
                            )}
                        />
                        {label}
                    </button>
                );
            })}
        </ButtonGroup>
    );
}
