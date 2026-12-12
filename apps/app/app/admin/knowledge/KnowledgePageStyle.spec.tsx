import type { KnowledgeFields } from '@gredice/storage/knowledge';
import { expect, test } from '@playwright/experimental-ct-react';
import { KnowledgePageStyle } from './KnowledgePageStyle';

const id = 'ee7286c9-3515-431a-a535-59ea5d0dffe0';
const path = `/api/knowledge/files/${id}`;
const files = [
    {
        id,
        name: 'Biljke.jpg',
        mime: 'image/jpeg',
        sectionId: 'demo',
        size: 50,
        hash: 'test',
    },
];

test('emoji, preset, private image and page width return only the changed preference', async ({
    mount,
    page,
}) => {
    const changes: KnowledgeFields[] = [];
    const props = {
        files,
        upload: async () => path,
        update: (value: KnowledgeFields) => {
            changes.push(value);
        },
    };
    const view = await mount(<KnowledgePageStyle {...props} fields={{}} />);
    const dialog = page.getByRole('dialog');
    await view.getByRole('button', { name: 'Dodaj ikonu' }).click();
    await dialog.getByRole('button', { name: '🌱' }).click();
    await view.getByRole('button', { name: 'Dodaj naslovnicu' }).click();
    await dialog.getByRole('button', { name: 'Kadulja' }).click();
    await view.getByRole('button', { name: 'Puna širina' }).click();
    await view.update(
        <KnowledgePageStyle
            {...props}
            fields={{ icon: '🌱', cover: 'sage', fullWidth: true }}
        />,
    );
    await expect(
        view.getByRole('button', { name: 'Puna širina' }),
    ).toHaveAttribute('aria-pressed', 'true');
    await view.getByRole('button', { name: 'Promijeni naslovnicu' }).click();
    await dialog.getByRole('button', { name: files[0].name }).click();
    await expect
        .poll(() => changes)
        .toEqual([
            { icon: '🌱' },
            { cover: 'sage' },
            { fullWidth: true },
            { cover: id },
        ]);
});

test('read-only pages show the private image and hide all editing actions', async ({
    mount,
}) => {
    const view = await mount(
        <KnowledgePageStyle
            upload={async () => path}
            fields={{ icon: '🌱', cover: id }}
            files={files}
        />,
    );
    await expect(view.locator('img')).toHaveAttribute('src', path);
    await expect(view.getByText('🌱')).toBeVisible();
    await expect(view.getByRole('button')).toHaveCount(0);
});
