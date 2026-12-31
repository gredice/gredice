import { Component, type ReactNode } from 'react';

/**
 * Stands in for Next.js, which throws an error with a `digest` to open another
 * page and has to get it back.
 */
export class NextSignalBoundary extends Component<
    { children: ReactNode },
    { signal: unknown }
> {
    state: { signal: unknown } = { signal: null };

    static getDerivedStateFromError(error: unknown) {
        return {
            signal: error instanceof Error && 'digest' in error && error.digest,
        };
    }

    render() {
        return this.state.signal === null ? (
            this.props.children
        ) : (
            <p>{`Next.js: ${this.state.signal}`}</p>
        );
    }
}
