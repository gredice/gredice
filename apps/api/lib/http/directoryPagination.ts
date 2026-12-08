import { z } from 'zod';

export const directorySearchPositionSchema = z.object({
    boost: z.number().nonnegative(),
    score: z.number().nonnegative(),
    entityType: z.string().min(1),
    id: z.number().int().positive(),
});
