/** Compilation stays pending until its geometry has committed to this Canvas. */
export class SceneGeometryUpdates {
    private pending = 0;
    private committedRevision = 0;

    get pendingCount() {
        return this.pending;
    }

    get revision() {
        return this.committedRevision;
    }

    /** A synchronous caster change shares the flush of any pending geometry. */
    markCommitted() {
        this.committedRevision++;
    }

    begin() {
        this.pending++;
        let active = true;
        return (committed = false) => {
            if (!active) return false;
            active = false;
            this.pending--;
            if (committed) this.markCommitted();
            return true;
        };
    }
}
