import { managePublicReadCache } from '../src/cache/publicReadCache';
import { closeStorage } from '../src/storage';

const [action] = process.argv.slice(2);
if (
    action !== 'status' &&
    action !== 'enable' &&
    action !== 'pause' &&
    action !== 'recover'
) {
    throw new Error('Choose status, enable, pause, or recover.');
}
if (action === 'recover' && !process.argv.includes('--writers-drained')) {
    throw new Error(
        'Recover only after pausing and verifying that in-flight writers have completed. Pass --writers-drained.',
    );
}
try {
    console.info(JSON.stringify(await managePublicReadCache(action), null, 2));
} finally {
    await closeStorage();
}
