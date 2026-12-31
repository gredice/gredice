import { fireworkBoxCollection } from '@gredice/js/fireworkBoxes';
import { closeStorage } from '../src/storage';
import { publishDraftBlocks } from './lib/publishDraftBlocks';

try {
    await publishDraftBlocks(fireworkBoxCollection);
} finally {
    await closeStorage();
}
