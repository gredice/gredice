import { createContext, useContext } from 'react';
import type { LayoutFarm, RenderOnlyPlants } from './GameSceneDetailContext';
import type { LayoutEditor } from './hud/LayoutItems';
import { persistLocalSandboxGarden } from './localSandboxGarden';

/** A host owns the sandbox snapshot and commits edits. No localStorage or account garden. */
export const ControlledSandboxContext = createContext<{
    farm: LayoutFarm;
    floorHeight: number;
    plants?: RenderOnlyPlants;
    bedNumbers: ReadonlyMap<string, string>;
    editor: LayoutEditor;
    save: typeof persistLocalSandboxGarden;
} | null>(null);

export function useControlledSandbox() {
    return useContext(ControlledSandboxContext);
}

export function useSaveSandbox() {
    return useControlledSandbox()?.save ?? persistLocalSandboxGarden;
}
