import { useGameFlags } from '../../GameFlagsContext';
import { useGameState } from '../../useGameState';

// The HUD changes only this garden runtime. A fresh scene reads its supplied
// flag again, including an explicit meadow=0 or meadow=1 in the profiler.
export function useMeadowEnabled() {
    const { enableGardenMeadowFlag = false } = useGameFlags();
    return useGameState(
        (state) => state.meadowDebugOverride ?? enableGardenMeadowFlag,
    );
}
