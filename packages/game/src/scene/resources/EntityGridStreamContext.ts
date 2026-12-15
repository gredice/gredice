import { createContext } from 'react';
import type { EntityGridStream } from '../../viewers/entityGridStream';

export const EntityGridStreamContext = createContext<EntityGridStream | null>(
    null,
);
