import { spawnSync } from 'node:child_process';
import { deployMigrations } from './migrationEvidence';

process.exitCode = await deployMigrations(() => {
    const result = spawnSync('pnpm', ['run', 'migrate:verify'], {
        stdio: 'inherit',
    });
    return result.status ?? 1;
});
