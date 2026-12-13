import { Chip } from '@gredice/ui/Chip';
import {
    type PublishingFormat,
    publishingFormatLabels,
} from '../../../src/social/publishingFormats';
import { publishingFormatIcons } from '../social-publishing/PublishingFormatPicker';

export function SocialPlanFormat({ format }: { format: PublishingFormat }) {
    const Icon = publishingFormatIcons[format];
    return (
        <Chip
            variant="soft"
            color={format === 'feed' ? 'neutral' : 'info'}
            size="sm"
            startDecorator={<Icon aria-hidden />}
        >
            {publishingFormatLabels[format]}
        </Chip>
    );
}
