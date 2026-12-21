import {
    GameInformationIcon,
    GameJournalIcon,
    GameSeedlingIcon,
    GameToolsIcon,
} from '@gredice/ui/GameIcons';
import { TabsList, TabsTrigger } from '@gredice/ui/Tabs';
import { cx } from '@gredice/ui/utils';
import {
    gameHoverHopClassName,
    gameHoverSwingClassName,
    gameHoverWiggleClassName,
    gameRiseClassName,
} from '../../shared-ui/game-motion';

/**
 * Base UI keeps the previous panel for its exit. Take it out of layout
 * at once so the new panel starts in place, visible from the first frame.
 */
export const raisedBedTabPanelClassName = cx(
    '[&[inert]]:hidden',
    gameRiseClassName,
);

// Each tab's artwork plays one detail when the tab is hovered or focused.
const diary = {
    value: 'diary',
    label: 'Dnevnik',
    Icon: GameJournalIcon,
    hoverClassName: gameHoverWiggleClassName,
};
const operations = {
    value: 'operations',
    label: 'Radnje',
    Icon: GameToolsIcon,
    hoverClassName: gameHoverSwingClassName,
};
const bedTabs = [
    diary,
    operations,
    {
        value: 'info',
        label: 'Informacije',
        Icon: GameInformationIcon,
        hoverClassName: gameHoverHopClassName,
    },
];
const plantTabs = [
    {
        value: 'lifecycle',
        label: 'Biljka',
        Icon: GameSeedlingIcon,
        hoverClassName: gameHoverWiggleClassName,
    },
    diary,
    operations,
];

/** Keep sibling destinations in the bed and plant details visually consistent. */
export function RaisedBedDetailsTabsList({
    view,
    showOperations = true,
}: {
    view: 'bed' | 'plant';
    showOperations?: boolean;
}) {
    const tabs = view === 'bed' ? bedTabs : plantTabs;
    return (
        <TabsList
            aria-label={view === 'bed' ? 'Detalji gredice' : 'Detalji biljke'}
            className="w-fit max-w-full self-center"
        >
            {tabs
                .filter(({ value }) => showOperations || value !== 'operations')
                .map(({ value, label, Icon, hoverClassName }) => (
                    <TabsTrigger
                        key={value}
                        value={value}
                        className="max-sm:gap-1 max-sm:px-2"
                    >
                        <Icon
                            aria-hidden
                            className={cx(
                                'size-4 shrink-0 sm:size-5',
                                hoverClassName,
                            )}
                        />
                        <span>{label}</span>
                    </TabsTrigger>
                ))}
        </TabsList>
    );
}
