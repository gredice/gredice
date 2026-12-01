import { validateRotatedBlockPlacement as validatePlacement } from '@gredice/js/rotatedBlockPlacement';
import type {
    ValidateRotatedBlockPlacementInput,
    ValidateRotatedBlockPlacementResult,
} from './gardenBlockMutationService';

export async function validateRotatedBlockPlacement(
    input: ValidateRotatedBlockPlacementInput,
): Promise<ValidateRotatedBlockPlacementResult> {
    return validatePlacement(input);
}
