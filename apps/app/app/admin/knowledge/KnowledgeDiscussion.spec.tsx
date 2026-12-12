import { expect, test } from '@playwright/experimental-ct-react';
import type { ComponentProps } from 'react';
import { KnowledgeDiscussionPanel } from './KnowledgeDiscussionPanel';

type Props = ComponentProps<typeof KnowledgeDiscussionPanel>;
type Command = NonNullable<Parameters<Props['request']>[2]>;
function demo() {
    const calls: Command[] = [];
    const root = {
        id: 'first',
        author: 'Luka',
        body: 'Provjera',
        mentions: ['Ana'],
        mentioned: true,
        mine: false,
        createdAt: new Date(),
        deletedAt: null,
        resolvedAt: null,
        parentId: null,
        canRemove: false,
    };
    const messages: Extract<
        Awaited<ReturnType<Props['request']>>,
        { ok: true }
    >['discussion']['messages'] = [root];
    let refreshes = 0;
    const props: Props = {
        id: 'page',
        sectionId: 'section',
        people: [{ id: 'lk', name: 'Luka' }],
        canEdit: true,
        version: 1,
        refresh() {
            refreshes++;
        },
        request: async (section, id, command) => {
            if (id !== 'page' || section !== 'section')
                throw Error('wrong item');
            if (command) {
                calls.push(command);
                if (command.type === 'post') {
                    if (calls.length === 1)
                        return { ok: false, error: 'Pokušajte ponovno.' };
                    messages.push({
                        ...root,
                        id: command.requestId,
                        mine: true,
                        author: 'Ana',
                        parentId: command.parentId,
                        body: command.body,
                        mentions: ['Luka'],
                        canRemove: true,
                    });
                } else if (command.type === 'resolve')
                    messages[0].resolvedAt = command.resolved
                        ? new Date()
                        : null;
                else
                    messages.splice(
                        messages.findIndex((m) => m.id === command.id),
                        1,
                    );
            }
            return { ok: true, discussion: { version: 2, messages } };
        },
    };
    return { props, calls, refreshes: () => refreshes };
}
test('reply, tagged person, safe retry, resolve and reopen conversation', async ({
    mount,
}) => {
    const { props, calls } = demo();
    const panel = await mount(<KnowledgeDiscussionPanel {...props} />);
    await panel.getByRole('button', { name: /Komentari/ }).click();
    await panel.getByRole('button', { name: 'Odgovori' }).click();
    const input = panel.getByLabel('Novi komentar');
    await input.fill('Pregledano');
    await panel.getByLabel('Spomeni člana').selectOption('lk');
    await panel.getByRole('button', { name: 'Pošalji odgovor' }).click();
    await expect(panel.getByRole('alert')).toHaveText('Pokušajte ponovno.');
    await expect(input).toHaveValue('Pregledano');
    await input.press('Control+Enter');
    await expect(panel.getByText('Pregledano', { exact: false })).toBeVisible();
    expect(calls[0]).toMatchObject({
        type: 'post',
        mentions: ['lk'],
        parentId: 'first',
        body: 'Pregledano',
    });
    expect(calls[1]).toEqual(calls[0]);
    await panel.getByRole('button', { name: 'Označi riješenim' }).click();
    await expect(panel.getByText('Nema otvorenih razgovora.')).toBeVisible();
    await panel.getByRole('button', { name: 'Riješeni' }).click();
    await panel.getByRole('button', { name: 'Ponovno otvori' }).click();
    await panel.getByRole('button', { name: 'Otvoreni' }).click();
    await expect(panel.getByRole('button', { name: 'Odgovori' })).toBeVisible();
});
test('read-only page can follow discussion, never post, and refreshes on a newer version', async ({
    mount,
}) => {
    const { props, calls, refreshes } = demo();
    const panel = await mount(
        <KnowledgeDiscussionPanel {...props} canEdit={false} />,
    );
    await panel.getByRole('button', { name: 'Prati promjene' }).click();
    await expect.poll(refreshes).toBe(1);
    await panel.getByRole('button', { name: /Komentari/ }).click();
    await expect(panel.getByText('Provjera', { exact: false })).toBeVisible();
    await expect(panel.getByRole('textbox')).toHaveCount(0);
    await expect(
        panel.getByRole('button', { name: /Odgovori|riješenim|Izbriši/ }),
    ).toHaveCount(0);
    expect(calls).toHaveLength(0);
});

test('a link to a comment opens its thread and focuses the requested message', async ({
    mount,
    page,
}) => {
    const { props } = demo();
    await mount(<KnowledgeDiscussionPanel {...props} target="first" />);
    await expect(page.locator('#komentar-first')).toBeFocused();
    await expect(page.getByText('Provjera', { exact: false })).toBeVisible();
});
