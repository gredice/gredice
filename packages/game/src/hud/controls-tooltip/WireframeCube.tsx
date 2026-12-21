import type { CSSProperties } from 'react';
import styles from './ControlsTooltip.module.css';
import type { ControlsDemo, CubeOptions } from './types';

type CubeStyle = CSSProperties & {
    '--cube-size': string;
    '--cube-x'?: string;
    '--cube-y'?: string;
    '--cube-scale'?: number;
    '--cube-turn'?: string;
};

/**
 * A grass block seen from the garden's isometric camera: a bright top and
 * two shaded sides, drawn as a CSS 3D cube so the help card can turn and
 * move it from its stylesheet. With `demo` it plays that part of the help
 * card's demonstration; otherwise it stands where its props put it.
 */
export function WireframeCube({
    demo,
    translateX = 0,
    translateY = 0,
    scale = 1,
    rotateY = 0,
    size = 42,
}: CubeOptions & { demo?: ControlsDemo }) {
    const style: CubeStyle = demo
        ? { '--cube-size': `${size.toString()}px` }
        : {
              '--cube-size': `${size.toString()}px`,
              '--cube-x': `${translateX.toString()}px`,
              '--cube-y': `${translateY.toString()}px`,
              '--cube-scale': scale,
              '--cube-turn': `${rotateY.toString()}deg`,
          };

    return (
        <div
            aria-hidden="true"
            className={styles.cube}
            data-demo={demo}
            style={style}
        >
            <div className={styles.cubeBody}>
                <span className={styles.cubeFace} data-face="top" />
                <span className={styles.cubeFace} data-face="right" />
                <span className={styles.cubeFace} data-face="left" />
                <span className={styles.cubeFace} data-face="front" />
                <span className={styles.cubeFace} data-face="back" />
            </div>
        </div>
    );
}
