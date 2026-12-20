import styles from './GameSettings.module.css';

/** A thin rule between the parts of a settings card. */
export const gameSettingsRuleClassName = styles.rule;

/** The heavy label of a setting, for labels outside a settings row. */
export const gameSettingsLabelClassName = styles.label;

/** The muted helper line under a setting. */
export const gameSettingsHintClassName = styles.hint;

/** The muted, tabular readout of a setting's value. */
export const gameSettingsValueClassName = styles.value;

/**
 * The raised cream face of a select trigger, for another button that
 * opens a list of choices, like a menu trigger.
 */
export const gameSettingsWellButtonClassName = styles.wellButton;

/**
 * A segmented control: put it on the `TabsList` of `@gredice/ui/Tabs` to
 * draw the tabs as a well of pills, the chosen one a grass candy.
 */
export const gameSegmentedClassName = styles.segmented;

/**
 * Settings that appear inside a card when another setting turns them on
 * (quiet hours, custom quality, a share link): the card's height eases
 * open around them instead of jumping. Put it on the element that mounts.
 */
export const gameSettingsRevealClassName = styles.reveal;
