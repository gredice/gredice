import { WebGLRenderer } from 'three';

const completionStatus = 0x91b1;

/**
 * The installed Three renderer on a context that only counts. Unit tests can
 * then check our use of its program cache against the real implementation.
 */
export function createFakeWebGlRenderer({ parallelCompile = true } = {}) {
    const state = {
        /** What the driver and the GPU report. */
        ready: true,
        gpuBusy: false,
        linked: 0,
        read: 0,
        deleted: 0,
        draws: 0,
    };
    const constants = new Map<string, number>();
    const constant = (name: string) => {
        const value = constants.get(name) ?? constants.size + 1;
        constants.set(name, value);
        return value;
    };
    const draw = () => {
        state.draws++;
    };
    const create = () => ({});
    const methods: Record<string, unknown> = {
        createBuffer: create,
        createFramebuffer: create,
        createProgram: create,
        createRenderbuffer: create,
        createShader: create,
        createTexture: create,
        createVertexArray: create,
        deleteProgram: () => {
            state.deleted++;
        },
        deleteSync: () => {},
        drawArrays: draw,
        drawArraysInstanced: draw,
        drawElements: draw,
        drawElementsInstanced: draw,
        fenceSync: create,
        getContextAttributes: () => ({}),
        getExtension: (name: string) => {
            if (name === 'WEBGL_multi_draw')
                return { multiDrawElementsWEBGL: draw };
            return parallelCompile && name === 'KHR_parallel_shader_compile'
                ? { COMPLETION_STATUS_KHR: completionStatus }
                : null;
        },
        getParameter: (name: number) => {
            if (name === constant('VERSION')) return 'WebGL 2.0';
            return name === constant('SCISSOR_BOX') ||
                name === constant('VIEWPORT')
                ? [0, 0, 1, 1]
                : 4096;
        },
        getProgramInfoLog: () => {
            state.read++;
            return '';
        },
        getProgramParameter: (_program: object, name: number) => {
            if (name === completionStatus) return state.ready;
            return name === constant('LINK_STATUS') ? true : 0;
        },
        getShaderInfoLog: () => '',
        getShaderPrecisionFormat: () => ({
            precision: 23,
            rangeMax: 127,
            rangeMin: 127,
        }),
        getSupportedExtensions: () => [],
        getSyncParameter: () =>
            constant(state.gpuBusy ? 'UNSIGNALED' : 'SIGNALED'),
        isContextLost: () => false,
        isSync: () => true,
        linkProgram: () => {
            state.linked++;
        },
    };
    const context = new Proxy(methods, {
        get(target, name) {
            if (typeof name !== 'string') return undefined;
            if (name in target) return target[name];
            return /^[A-Z\d_]+$/.test(name) ? constant(name) : () => null;
        },
    });
    const listeners = new Map<string, (event: object) => void>();
    const canvas = {
        addEventListener: (type: string, listener: () => void) => {
            listeners.set(type, listener);
        },
        height: 1,
        removeEventListener: (type: string) => {
            listeners.delete(type);
        },
        style: {},
        width: 1,
    };
    const renderer: WebGLRenderer = Reflect.construct(WebGLRenderer, [
        { canvas, context },
    ]);
    return {
        renderer,
        state,
        /** Three rebuilds its program cache on the same renderer. */
        restoreContext() {
            const event = { preventDefault: () => {} };
            listeners.get('webglcontextlost')?.(event);
            listeners.get('webglcontextrestored')?.(event);
        },
    };
}
