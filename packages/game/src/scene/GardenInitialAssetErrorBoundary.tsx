import { Component, type PropsWithChildren } from 'react';
import type { GardenInitialReveal } from './gardenInitialReveal';

export class GardenInitialAssetErrorBoundary extends Component<
    PropsWithChildren<{ reveal: GardenInitialReveal }>,
    { reveal: GardenInitialReveal; failed: boolean }
> {
    state = { reveal: this.props.reveal, failed: false };

    static getDerivedStateFromProps(
        { reveal }: { reveal: GardenInitialReveal },
        state: { reveal: GardenInitialReveal },
    ) {
        return reveal === state.reveal ? null : { reveal, failed: false };
    }

    static getDerivedStateFromError() {
        return { failed: true };
    }

    componentDidCatch() {
        this.props.reveal.assetUnavailable();
    }

    render() {
        return this.state.failed ? null : this.props.children;
    }
}
