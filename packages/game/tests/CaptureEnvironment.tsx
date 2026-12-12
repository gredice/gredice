import { Environment, type EnvironmentProps } from '../src/scene/Environment';
import { StarFieldSeedContext } from '../src/scene/Stars';

export function CaptureEnvironment(props: EnvironmentProps) {
    return (
        <StarFieldSeedContext.Provider value={1}>
            <Environment {...props} />
        </StarFieldSeedContext.Provider>
    );
}
