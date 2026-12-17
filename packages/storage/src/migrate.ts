import { neonPoolErrorDetails } from './neonPoolError';
import { closeStorage, migrate } from './storage';

const main = async () => {
    try {
        console.info('Starting migration...');
        const start = Date.now();
        await migrate();
        console.info('Migration completed in', Date.now() - start, 'ms');
    } catch (error) {
        console.error('Error during migration:', neonPoolErrorDetails(error));
        process.exitCode = 1;
    } finally {
        await closeStorage();
    }
};

main().catch((error: unknown) => {
    console.error(
        'Error closing migration storage:',
        neonPoolErrorDetails(error),
    );
    process.exitCode = 1;
});
