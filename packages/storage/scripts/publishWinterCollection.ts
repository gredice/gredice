import { winterCollection } from '@gredice/js/winterCollection';
import { closeStorage } from '../src/storage';
import { publishDraftBlocks } from './lib/publishDraftBlocks';

try {
    await publishDraftBlocks(winterCollection);
} finally {
    await closeStorage();
}
