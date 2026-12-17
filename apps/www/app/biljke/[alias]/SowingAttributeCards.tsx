import type { PlantData } from '@gredice/client';
import {
    GameSeedlingIcon,
    GameSowingDepthIcon,
    GameThermometerIcon,
    GameTimerIcon,
} from '@gredice/ui/GameIcons';
import { AttributeCard } from '../../../components/attributes/DetailCard';

export function SowingAttributeCards({
    attributes,
}: {
    attributes: PlantData['attributes'] | undefined;
}) {
    const formatDayRange = (
        min?: number | null,
        max?: number | null,
    ): string => {
        if (min == null && max == null) {
            return '-';
        }
        if (min != null && max != null) {
            if (min === max) {
                return `${min} ${min === 1 ? 'dan' : 'dana'}`;
            }
            return `${min}-${max} dana`;
        }
        const value = min ?? max;
        return value == null ? '-' : `${value} ${value === 1 ? 'dan' : 'dana'}`;
    };

    return (
        <div className="grid grid-cols-2 gap-2">
            <AttributeCard
                icon={<GameSowingDepthIcon aria-hidden />}
                header="Dubina sijanja"
                value={`${
                    attributes?.seedingDepth != null
                        ? attributes.seedingDepth
                        : '-'
                } cm`}
            />
            <AttributeCard
                icon={<GameSeedlingIcon aria-hidden />}
                header="Klijanje"
                value={attributes?.germinationType ?? '-'}
            />
            <AttributeCard
                icon={<GameThermometerIcon aria-hidden />}
                header="Temperatura klijanja"
                value={`${attributes?.gernimationTemperature ?? '-'}°C`}
            />
            <AttributeCard
                icon={<GameTimerIcon aria-hidden />}
                header="Vrijeme klijanja"
                value={formatDayRange(
                    attributes?.germinationWindowMin,
                    attributes?.germinationWindowMax,
                )}
            />
        </div>
    );
}
