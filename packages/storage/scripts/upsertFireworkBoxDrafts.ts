import { fireworkBoxCollection } from '@gredice/js/fireworkBoxes';
import { upsertDraftBlockEntities } from './lib/upsertDraftBlockEntities';

await upsertDraftBlockEntities(fireworkBoxCollection);
