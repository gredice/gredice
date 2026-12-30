import { slugify } from '@gredice/js/slug';
import type { SectionData } from '@gredice/ui/cms';
import {
    GameCameraIcon,
    GameDeliveryIcon,
    GameHarvestIcon,
    GameSeedlingIcon,
} from '@gredice/ui/GameIcons';
import { Typography } from '@gredice/ui/Typography';

const icons = new Map([
    ['odaberi-biljke-i-slozi-gredicu', GameSeedlingIcon],
    ['prati-sadnju-i-rast', GameCameraIcon],
    ['naruci-berbu-spremnih-plodova', GameHarvestIcon],
    ['odaberi-nacin-i-termin-preuzimanja', GameDeliveryIcon],
]);

export function DeliverySteps({ steps }: { steps: SectionData[] }) {
    return (
        <ol className="grid w-full gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {steps.map((step, index) => {
                const id = slugify(step.header ?? '');
                const Icon = icons.get(id);
                return (
                    <li
                        key={id}
                        className="flex flex-col gap-3 rounded-2xl border border-tertiary border-b-4 bg-card p-5 sm:p-6"
                    >
                        <div
                            className="flex items-start justify-between gap-3"
                            aria-hidden
                        >
                            {Icon && <Icon className="size-16" />}
                            <span className="grid size-8 place-items-center rounded-full bg-brand/15 font-semibold text-brand">
                                {index + 1}
                            </span>
                        </div>
                        <Typography level="h5" component="h3" id={id}>
                            {step.header}
                        </Typography>
                        <Typography
                            level="body1"
                            secondary
                            className="text-pretty leading-relaxed"
                        >
                            {step.description}
                        </Typography>
                    </li>
                );
            })}
        </ol>
    );
}
