import type { PlantData } from '@gredice/client';
import {
    GameRulerIcon,
    GameSeedlingIcon,
    GameSowingDepthIcon,
    GameThermometerIcon,
    GameTimerIcon,
} from '@gredice/ui/GameIcons';
import { AttributeCard } from '../../../components/attributes/DetailCard';
import { PlantFieldEstimate } from './PlantFieldEstimate';

export function SowingAttributeCards({
    attributes,
    plantName,
}: {
    attributes: PlantData['attributes'] | undefined;
    plantName: string;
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
            <PlantFieldEstimate
                distance={attributes?.seedingDistance}
                plantName={plantName}
            />
            <AttributeCard
                icon={<GameRulerIcon aria-hidden />}
                header="Razmak u planu sadnje"
                value={
                    attributes?.seedingDistance &&
                    attributes.seedingDistance > 0 &&
                    Number.isFinite(attributes.seedingDistance)
                        ? `${attributes.seedingDistance.toLocaleString('hr-HR')} cm`
                        : undefined
                }
            />
            <p className="col-span-2 text-sm text-secondary-foreground">
                Polja u aplikaciji služe za planiranje. Na gredici razmak između
                odraslih biljaka i redova ovisi o sorti i načinu uzgoja. Pri
                rasporedu treba ostaviti mjesta i uz rubove gredice i staze.
            </p>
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
