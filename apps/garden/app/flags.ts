import { vercelAdapter } from '@flags-sdk/vercel';
import { booleanFlagOptions } from '@gredice/js/featureFlags';
import { flag } from 'flags/next';
import { isAdventEpicPreviewEnabled } from './adventEpicPreview';

export const deliveryChargeAtCheckoutFlag = flag<boolean>({
    key: 'deliveryChargeAtCheckout',
    description: 'Naplata dostave pri završetku kupnje.',
    decide: () => false,
    options: booleanFlagOptions,
});

export const addressDistanceVerificationFlag = flag<boolean>({
    key: 'addressDistanceVerification',
    description: 'Provjera adrese i upozorenje ako je izvan područja dostave.',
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
    description: 'Prikaz mjerenja i postavki scene u vrtu.',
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
    description: 'Novi izgled adventskog kalendara Zimski vrt.',
    ...(process.env.FLAGS
        ? { adapter: vercelAdapter }
        : { decide: () => false }),
    defaultValue: false,
    options: booleanFlagOptions,
});

export const enableAdventCalendarDateSimulationFlag = flag<boolean>({
    key: 'enableAdventCalendarDateSimulation',
    description:
        'Pregled probnog adventskog kalendara prema satu iz Debug HUD-a.',
    ...(process.env.FLAGS
        ? { adapter: vercelAdapter }
        : { decide: () => false }),
    defaultValue: false,
    options: booleanFlagOptions,
});

export const enableSuncokretDebugFlag = flag<boolean>({
    key: 'enableSuncokretDebug',
    description: 'Dijagnostički podaci u razgovorima sa Suncokretom.',
    decide: () => false,
    options: booleanFlagOptions,
});

export const enableGardenAvatarFlag = flag<boolean>({
    key: 'enableGardenAvatar',
    description: 'Šetnja vrtom s kamerom iz prvog ili trećeg lica.',
    ...(process.env.FLAGS
        ? { adapter: vercelAdapter }
        : { decide: () => false }),
    defaultValue: false,
    options: booleanFlagOptions,
});

export const enableGardenWebGpuFlag = flag<boolean>({
    key: 'enableGardenWebGpu',
    description:
        'Prikaz vrta uz WebGPU i prijelaz na WebGL 2 ako WebGPU nije dostupan.',
    ...(process.env.FLAGS
        ? { adapter: vercelAdapter }
        : { decide: () => false }),
    defaultValue: false,
    options: booleanFlagOptions,
});

export const enableGardenMeadowFlag = flag<boolean>({
    key: 'enableGardenMeadow',
    description:
        'Gusta livadska trava u 3D vrtu za usporedbu performansi uređaja.',
    ...(process.env.FLAGS
        ? { adapter: vercelAdapter }
        : { decide: () => false }),
    defaultValue: false,
    options: booleanFlagOptions,
});
