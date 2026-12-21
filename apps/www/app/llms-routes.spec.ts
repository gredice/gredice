import assert from 'node:assert/strict';
import test from 'node:test';
import * as llmsRoute from './llms.txt/route.ts';
import * as llmsFullRoute from './llms-full.txt/route.ts';

async function assertLlmsResponse(response: Response) {
    assert.equal(response.status, 200);
    assert.equal(
        response.headers.get('Content-Type'),
        'text/plain; charset=utf-8',
    );

    const body = await response.text();

    assert.match(body, /# Gredice/);
    assert.match(body, /Accept: text\/markdown/);
    assert.match(body, /## When to use Gredice/);
    assert.match(body, /## Core Resources/);
    assert.match(body, /## Company and Support/);
    assert.match(body, /## Policies/);
    assert.match(body, /\[Home\]\(https:\/\/www\.gredice\.com\/\)/);
    assert.match(body, /\[Plants\]\(https:\/\/www\.gredice\.com\/biljke\)/);
    assert.match(
        body,
        /\[Harvest quality and safety\]\(https:\/\/www\.gredice\.com\/kvaliteta-i-sigurnost-uroda\)/,
    );
    assert.match(
        body,
        /\[Gredice MCP server\]\(https:\/\/www\.gredice\.com\/mcp\)/,
    );
    assert.match(
        body,
        /\[Gredice MCP endpoint\]\(https:\/\/api\.gredice\.com\/api\/mcp\)/,
    );
    assert.match(
        body,
        /\[MCP scope metadata\]\(https:\/\/api\.gredice\.com\/\.well-known\/oauth-protected-resource\/api\/mcp\)/,
    );
    assert.match(body, /short-lived personal token for read-only access/);
    assert.match(
        body,
        /\[Gredice Public API OpenAPI specification\]\(https:\/\/www\.gredice\.com\/openapi\.json\)/,
    );
    assert.match(
        body,
        /\[Gredice Public API quickstart\]\(https:\/\/www\.gredice\.com\/docs\)/,
    );
    assert.match(body, /GET \/api\/v1\/search with q set to .*rajčica/);
    assert.match(body, /user's account-scoped, read-only token/);
    assert.match(
        body,
        /\[Zagreb vegetable delivery\]\(https:\/\/www\.gredice\.com\/dostava-povrca-zagreb\)/,
    );
    assert.match(body, /\[About\]\(https:\/\/www\.gredice\.com\/o-nama\)/);
    assert.match(body, /\[Contact\]\(https:\/\/www\.gredice\.com\/kontakt\)/);
    assert.match(
        body,
        /\[Privacy policy\]\(https:\/\/www\.gredice\.com\/legalno\/politika-privatnosti\)/,
    );
}

test('llms.txt route serves plain text with core sections and canonical links', async () => {
    await assertLlmsResponse(llmsRoute.GET());
});

test('llms-full.txt route serves the same plain text response', async () => {
    assert.equal(llmsFullRoute.GET, llmsRoute.GET);

    await assertLlmsResponse(llmsFullRoute.GET());
});
