import { blobGuardLaunchArgs } from '../../../scripts/blob-test-fixtures.mjs';

export const metalArgs = ['--use-gl=angle', '--use-angle=metal'];

// CI runners have no GPU. Keep the software fallback scoped to the trusted
// WebGL fixtures, including local comparisons against CI reference images.
const swiftShaderArgs = [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
];

export const useSwiftShader =
    Boolean(process.env.CI) || process.env.GREDICE_TEST_SWIFTSHADER === '1';

export const webglArgs = useSwiftShader
    ? swiftShaderArgs
    : process.platform === 'darwin'
      ? metalArgs
      : ['--enable-gpu'];

export const webglLaunchOptions = {
    args: [...blobGuardLaunchArgs(), ...webglArgs],
};
export const snapshotLaunchOptions = {
    args: [...blobGuardLaunchArgs(), ...swiftShaderArgs],
};
