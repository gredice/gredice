import { List } from '@gredice/ui/List';
import { ListItem } from '@gredice/ui/ListItem';
import { SelectItems } from '@gredice/ui/SelectItems';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import { Fragment, type ReactElement } from 'react';
import { GameMedallion } from '../shared-ui/game-pieces/GamePieces';
import styles from './OverviewNavigation.module.css';
import { overviewNavGroups, overviewNavItems } from './overviewNavigationItems';

const selectItems = overviewNavItems.map(({ icon, label, value }) => ({
    icon,
    label,
    value,
}));

function navMedallion(icon: ReactElement) {
    return <GameMedallion size="sm">{icon}</GameMedallion>;
}

/**
 * The sections of the profile modal. Phones pick one from a cream select;
 * desktop lists them with a medallion each, the open one as a grass candy.
 */
export function OverviewNavigation({
    allowedSections,
    value,
    onValueChange,
}: {
    allowedSections?: ReadonlySet<string>;
    value?: string;
    onValueChange: (value: string) => void;
}) {
    const groups = allowedSections
        ? overviewNavGroups
              .map((group) => ({
                  ...group,
                  items: group.items.filter((item) =>
                      allowedSections.has(item.value),
                  ),
              }))
              .filter((group) => group.items.length > 0)
        : overviewNavGroups;

    return (
        <>
            <SelectItems
                className="md:hidden [&_button]:rounded-2xl [&_button]:border-2 [&_button]:border-tertiary [&_button]:bg-background [&_button]:font-bold"
                placeholder="Odaberi odjeljak"
                value={value}
                onValueChange={onValueChange}
                items={
                    allowedSections
                        ? selectItems.filter((item) =>
                              allowedSections.has(item.value),
                          )
                        : selectItems
                }
            />
            <List
                className="md:pr-4 hidden md:flex"
                aria-label="Odjeljci profila"
                spacing={1}
            >
                {groups.map((group) => (
                    <Fragment key={group.label}>
                        <Typography
                            level="body3"
                            uppercase
                            className={styles.groupLabel}
                        >
                            {group.label}
                        </Typography>
                        {group.items.map((item) => {
                            const medallion = navMedallion(item.icon);
                            return item.href ? (
                                <ListItem
                                    key={item.nodeId}
                                    className={styles.item}
                                    href={item.href}
                                    label={item.label}
                                    startDecorator={medallion}
                                />
                            ) : (
                                <ListItem
                                    key={item.nodeId}
                                    className={cx(
                                        styles.item,
                                        value === item.value && styles.selected,
                                    )}
                                    nodeId={item.nodeId}
                                    label={item.label}
                                    startDecorator={medallion}
                                    selected={value === item.value}
                                    onSelected={() => onValueChange(item.value)}
                                />
                            );
                        })}
                    </Fragment>
                ))}
            </List>
        </>
    );
}
