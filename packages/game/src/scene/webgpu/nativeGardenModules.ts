// Import this only through `loadNativeGarden()`: it brings Three's WebGPU build.
export {
    MeshDistortMaterial as NativeDistortMaterial,
    MeshWobbleMaterial as NativeWobbleMaterial,
} from '@react-three/drei/webgpu';
export { createNativeGroundDecorationMaterial } from '../../entities/groundDecorations/nativeGroundDecorationMaterial';
export { createNativeMeadow } from '../../entities/groundDecorations/nativeMeadow';
export { createNativeMulchPatchMaterial } from '../../entities/raisedBed/nativeMulchPatchMaterial';
export { createNativeSlugFade } from '../../entities/slugs/nativeSlugFade';
export {
    createNativePlantCard,
    createNativePlantSprite,
} from '../../generators/plant/lib/nativePlantBillboardMaterial';
export { createNativePlantPart } from '../../generators/plant/lib/nativePlantPart';
export {
    createNativeRainPuddle,
    createNativeRainRipple,
    createNativeRainSplash,
} from '../../rain/nativeRainSurfaces';
export { createNativeSnowOverlay } from '../../snow/nativeSnowOverlay';
export { createNativeSpriteWobbleMaterial } from '../../sprites/nativeSpriteWobbleMaterial';
export { createNativeWarmPropSmoke } from '../../warmProps/nativeWarmPropSmoke';
export { createNativeModelLodFade } from '../modelLod/nativeModelLodFade';
export { createNativeAutumnLeafMaterial } from '../nativeAutumnLeafMaterial';
export { createNativeAutumnLeafMotionMaterial } from '../nativeAutumnLeafMotion';
export { bindNativeAutumnPropWind } from '../nativeAutumnPropWind';
export { createNativeMorningMist } from '../nativeMorningMist';
export { createNativeRainDrops } from '../Rain/nativeRainDrops';
export {
    createNativeSnowDiscs,
    createNativeSnowIcons,
} from '../Snow/nativeSnowFlakes';
export { createNativeSnowSparkles } from '../Snow/nativeSnowSparkles';
export { createNativeMistRoll } from '../weather/fog/nativeMistRoll';
export {
    createNativeCloudBand,
    createNativeCloudBandData,
} from '../weather/sky/nativeCloudBand';
export { createNativeBolt } from '../weather/storm/nativeBolt';
export { createNativeWindSwoosh } from '../weather/wind/nativeWindSwoosh';
export {
    createNativeEclipseOverlay,
    createNativeMeteor,
    createNativeMoon,
    createNativeSolarEclipse,
    createNativeStars,
    createNativeSun,
} from './nativeCelestialMaterials';
export { getNativeCloudShadowUniforms } from './nativeCloudShadow';
export { configureNativeGardenLighting } from './nativeGardenLighting';
export { configureNativeGardenToneMapping } from './nativeGardenToneMapping';
export { createNativeGroundingShadowMaterial } from './nativeGroundingShadowMaterial';
export {
    clearNativeGroundMist,
    writeNativeGroundMist,
} from './nativeGroundMist';
export {
    createNativeOutlineComposite,
    createNativeOutlineHorizontal,
} from './nativeHoverOutlineMaterials';
export {
    createNativeIdleBreathingMaterial,
    isNativeIdleBreathingMaterial,
} from './nativeIdleBreathing';
export { createNativeSkyGradient } from './nativeSkyGradient';
export { createNativeStandardMaterial } from './nativeStandardMaterial';
export { createNativeStaticContactShadow } from './nativeStaticContactShadow';
export { createNativeTerrainWeather } from './nativeTerrainWeather';
export { createNativeColdBreath, createNativeSteam } from './nativeVapour';
export { createNativeWaterMaterial } from './nativeWaterMaterial';
export {
    createNativeGroundPatchMaterial,
    createOpaquePreviewMaterial,
} from './opaquePreviewMaterials';
