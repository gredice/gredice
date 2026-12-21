export type DeviceType = 'desktop' | 'tablet' | 'mobile';

export type CubeOptions = {
    translateX?: number;
    translateY?: number;
    scale?: number;
    rotateY?: number;
    size?: number;
};

export type RotateDirection = 'cw' | 'ccw';
export type PanKey = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight';

/**
 * Which part of the help's demonstration a piece plays inside the help card
 * (`ControlsTooltip.module.css`). A piece with no demo stands still where
 * its props put it.
 */
export type ControlsDemo =
    | 'pan'
    | 'zoom'
    | 'rotate'
    | 'pickup'
    | 'turn'
    | 'options';
