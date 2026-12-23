import type { Mesh } from 'three';

/** After this a model switches to its new level without a fade. */
const maximumFadeLinkMs = 500;

/** 'linking' keeps the displayed level. 'late' gives up on the fade. */
export type ModelLodFadeLink = () => 'linking' | 'linked' | 'late';

/**
 * Links the programs of prepared fades before their first draw. A model keeps
 * its displayed level meanwhile, so a fade never waits for the driver.
 */
export class ModelLodFadeLinks {
    private queued: Mesh[] = [];

    constructor(
        private readonly startLinks: (meshes: readonly Mesh[]) => void,
        private readonly isLinked: (mesh: Mesh) => boolean,
        private readonly now = () => performance.now(),
    ) {}

    /** The links start with the flush at the end of this frame's updates. */
    add = (mesh: Mesh): ModelLodFadeLink => {
        this.queued.push(mesh);
        const deadline = this.now() + maximumFadeLinkMs;
        return () => {
            if (this.queued.includes(mesh)) return 'linking';
            if (this.isLinked(mesh)) return 'linked';
            return this.now() < deadline ? 'linking' : 'late';
        };
    };

    /** Together, because each call into Three walks the scene for its lights. */
    flush() {
        if (!this.queued.length) return;
        const meshes = this.queued;
        this.queued = [];
        this.startLinks(meshes);
    }
}
