/** Compilation stays pending until its geometry has committed to this Canvas. */
export class SceneGeometryUpdates {
    private pending = 0;
    private committedRevision = 0;
    private lastImmediateRevision = 0;

    get pendingCount() {
        return this.pending;
    }

    get revision() {
        return this.committedRevision;
    }

    /** Prop packets may be recompiled repeatedly while model detail settles. */
    onlyPropsSince(revision: number) {
        return (
            revision < this.committedRevision &&
            revision >= this.lastImmediateRevision
        );
    }

    /** A synchronous caster change shares the flush of any pending geometry. */
    markCommitted() {
        this.lastImmediateRevision = ++this.committedRevision;
    }

    begin(kind: 'geometry' | 'prop' = 'geometry') {
        this.pending++;
        let active = true;
        return (committed = false) => {
            if (!active) return false;
            active = false;
            this.pending--;
            if (committed) {
                if (kind === 'prop') this.committedRevision++;
                else this.markCommitted();
            }
            return true;
        };
    }
}
