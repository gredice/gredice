import { winterCollection } from '@gredice/js/winterCollection';
import { upsertDraftBlockEntities } from './lib/upsertDraftBlockEntities';

await upsertDraftBlockEntities(winterCollection);
