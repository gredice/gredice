import { createContext } from 'react';
import type { GardenInitialReveal } from './gardenInitialReveal';

export const GardenInitialRevealContext =
    createContext<GardenInitialReveal | null>(null);
