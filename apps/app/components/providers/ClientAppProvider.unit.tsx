import assert from 'node:assert/strict';
import test from 'node:test';
import { useQuery } from '@tanstack/react-query';
import { renderToString } from 'react-dom/server';
import { ClientAppProvider } from './ClientAppProvider';

// Admin lists seed their query with the rows the server just read.
function List({ row }: { row: string }) {
    const { data } = useQuery({
        queryKey: ['list'],
        queryFn: () => row,
        initialData: row,
    });
    return data;
}

function serverRender(row: string) {
    return renderToString(
        <ClientAppProvider>
            <List row={row} />
        </ClientAppProvider>,
    );
}

test('a server render never shows rows from an earlier request', () => {
    assert.match(serverRender('Stari naziv'), /Stari naziv/);
    assert.match(serverRender('Novi naziv'), /Novi naziv/);
});
