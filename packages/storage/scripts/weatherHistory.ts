import { execFileSync } from 'node:child_process';
import { z } from 'zod';
import { closeStorage } from '../src/storage';
import { weatherClient, weatherTable } from '../src/weather/weatherTable';
import {
    checkHistory,
    copyHistory,
    MigrationCheckError,
} from './weatherHistoryMigration';

async function main() {
    const args = process.argv.slice(2);
    const [mode] = args;
    if (
        !(
            (args.length === 1 && mode === 'verify') ||
            (args.length === 2 &&
                args[1] === '--apply' &&
                (mode === 'copy' ||
                    mode === 'seal' ||
                    mode === 'restore' ||
                    mode === 'reopen'))
        )
    ) {
        console.error(
            'Expected verify, copy --apply, seal --apply, restore --apply or reopen --apply',
        );
        process.exitCode = 2;
        return;
    }
    if (!process.env.POSTGRES_URL || process.env.VERCEL)
        throw new MigrationCheckError('Operator environment required');
    const table = weatherTable(
        weatherClient(async () => {
            const raw = execFileSync(
                'az',
                [
                    'account',
                    'get-access-token',
                    '--subscription',
                    'Gredice Azure subscription',
                    '--resource',
                    'https://storage.azure.com/',
                    '--output',
                    'json',
                ],
                { encoding: 'utf8', timeout: 15000 },
            );
            const token = z
                .object({
                    accessToken: z.string().min(1),
                    expires_on: z.number(),
                })
                .parse(JSON.parse(raw));
            return {
                token: token.accessToken,
                expiresOnTimestamp: token.expires_on * 1000,
            };
        }),
    );
    const result =
        mode === 'copy'
            ? await copyHistory(table)
            : await checkHistory(table, mode);
    console.info('Weather history migration', { mode, ...result });
}

main()
    .catch((error) => {
        console.error('Weather history migration failed', {
            name: error instanceof Error ? error.name : 'Unknown',
            reason:
                error instanceof MigrationCheckError
                    ? error.message
                    : undefined,
            status:
                error instanceof Error && 'statusCode' in error
                    ? error.statusCode
                    : undefined,
        });
        process.exitCode = 1;
    })
    .finally(closeStorage);
