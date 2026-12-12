import { vercelAdapter } from '@flags-sdk/vercel';
import { booleanFlagOptions } from '@gredice/js/featureFlags';
import { flag } from 'flags/next';
import { isAdventEpicPreviewEnabled } from './adventEpicPreview';

export const deliveryChargeAtCheckoutFlag = flag<boolean>({
    key: 'deliveryChargeAtCheckout',
    description:
        'Whether to enable charging the delivery while doing checkout.',
    decide: () => false,
    options: booleanFlagOptions,
});

export const addressDistanceVerificationFlag = flag<boolean>({
    key: 'addressDistanceVerification',
    description:
        'Enable address verification and indicator that the address is outside of delivery location.',
    decide: () => false,
    options: booleanFlagOptions,
});

export const enableDebugCloseupFlag = flag<boolean>({
    key: 'enableDebugCloseup',
    decide: () => false,
    options: booleanFlagOptions,
});

export const enableDebugHudFlag = flag<boolean>({
    key: 'enableDebugHud',
    decide: () => false,
    options: booleanFlagOptions,
});

export const enableAdventEpicTestingFlag = flag<boolean>({
    key: 'enableAdventEpicTesting',
    description:
        'Enable the isolated Advent testing tools and Zimski vrt in preview builds.',
    decide: () =>
        isAdventEpicPreviewEnabled(
            process.env.VERCEL_ENV,
            process.env.GREDICE_ADVENT_EPIC_PREVIEW,
        ),
    defaultValue: false,
    options: booleanFlagOptions,
});

export const enableAdventCalendarRedesignFlag = flag<boolean>({
    key: 'enableAdventCalendarRedesign',
    description: 'Show the Zimski vrt Advent calendar design.',
    ...(process.env.FLAGS
        ? { adapter: vercelAdapter }
        : { decide: () => false }),
    defaultValue: false,
    options: booleanFlagOptions,
});

export const enableAdventCalendarDateSimulationFlag = flag<boolean>({
    key: 'enableAdventCalendarDateSimulation',
    description:
        'Preview an isolated Advent calendar using the Debug HUD clock.',
    ...(process.env.FLAGS
        ? { adapter: vercelAdapter }
        : { decide: () => false }),
    defaultValue: false,
    options: booleanFlagOptions,
});

export const enableSuncokretDebugFlag = flag<boolean>({
    key: 'enableSuncokretDebug',
    description: 'Show Suncokret AI debug metadata in chat conversations.',
    decide: () => false,
    options: booleanFlagOptions,
});

export const enableGardenAvatarFlag = flag<boolean>({
    key: 'enableGardenAvatar',
    description:
        'Enable the experimental walkable gardener with POV and third-person cameras.',
    ...(process.env.FLAGS
        ? { adapter: vercelAdapter }
        : { decide: () => false }),
    defaultValue: false,
    options: booleanFlagOptions,
});

export const enableGardenWebGpuFlag = flag<boolean>({
    key: 'enableGardenWebGpu',
    description:
        'Test the native WebGPU garden renderer with WebGL 2 fallback.',
    ...(process.env.FLAGS
        ? { adapter: vercelAdapter }
        : { decide: () => false }),
    defaultValue: false,
    options: booleanFlagOptions,
});
