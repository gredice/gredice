import { cx } from '@gredice/ui/utils';
import Image from 'next/image';

// Flex weights line each layer up with its band in the cross-section photo.
const soilLayers = [
    {
        name: 'Gornji sloj',
        share: '10 %',
        description: 'Organsko tlo koje se koristi za sadnju biljaka.',
        className: 'flex-[28_1_0%]',
    },
    {
        name: 'Srednji sloj',
        share: '90 %',
        description: 'Mješavina koja podržava hranjivost i drenažu.',
        className: 'flex-[45_1_0%]',
    },
    {
        name: 'Prirodno tlo',
        description: 'Temelj na kojem se gredica postavlja.',
        className: 'flex-[27_1_0%]',
    },
];

/** Soil cross-section beside its three layers, for the dark soil step. */
export function RaisedBedSoilLayers() {
    return (
        <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 sm:gap-6">
            <div className="relative min-h-72 overflow-hidden rounded-xl sm:min-h-80">
                <Image
                    src="/assets/raised-beds/soil-composition.png"
                    alt="Sastav tla podignutih gredica"
                    fill
                    sizes="(min-width: 1024px) 220px, 40vw"
                    className="object-cover"
                />
            </div>
            <ol className="flex flex-col">
                {soilLayers.map((layer) => (
                    <li
                        key={layer.name}
                        className={cx(
                            'flex flex-col gap-0.5 border-t pt-2.5 pb-3',
                            layer.className,
                        )}
                    >
                        {layer.share ? (
                            <span className="font-[family-name:var(--font-montserrat)] text-3xl font-medium leading-tight tabular-nums">
                                {layer.share}
                            </span>
                        ) : null}
                        <span className="font-semibold">{layer.name}</span>
                        <span className="text-pretty text-sm text-secondary-foreground">
                            {layer.description}
                        </span>
                    </li>
                ))}
            </ol>
        </div>
    );
}
