import assert from 'node:assert/strict';
import test from 'node:test';
import {
    fetch,
    getGlobalDispatcher,
    MockAgent,
    setGlobalDispatcher,
} from 'undici';
import {
    knowledgeHash,
    readKnowledgeObject,
    writeKnowledgeObject,
} from '../src/repositories/knowledgeObjects';

test('private Blob requires a dedicated credential and checks bytes on retries and reads', async (t) => {
    const env = process.env;
    const old = getGlobalDispatcher();
    const agent = new MockAgent();
    agent.disableNetConnect();
    setGlobalDispatcher(agent);
    t.after(async () => {
        process.env = env;
        setGlobalDispatcher(old);
        await agent.close();
    });
    const token = 'vercel_blob_rw_fixture_private';
    const origin = 'http://127.0.0.1:9999';
    process.env = {
        VERCEL_ENV: 'production',
        VERCEL_BLOB_API_URL: origin,
        BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_fixture_public',
    };
    const bytes = Buffer.from('test');
    const file = {
        id: 'one',
        sectionId: 'section',
        name: 'internal.txt',
        mime: 'text/plain',
        size: bytes.length,
        hash: knowledgeHash(bytes),
    };
    const key = `knowledge/${file.sectionId}/${file.hash}`;
    agent
        .get(origin)
        .intercept({
            method: 'PUT',
            path: `/?pathname=${encodeURIComponent(key)}`,
            headers: {
                authorization: `Bearer ${token}`,
                'x-vercel-blob-access': 'private',
                'x-add-random-suffix': '0',
                'x-allow-overwrite': '1',
            },
        })
        .reply(200, { pathname: key })
        .times(2);
    await assert.rejects(writeKnowledgeObject(file, bytes), /nije postavljena/);
    process.env.KNOWLEDGE_BLOB_READ_WRITE_TOKEN =
        process.env.BLOB_READ_WRITE_TOKEN;
    await assert.rejects(readKnowledgeObject(file), /nije ispravno/);
    process.env.KNOWLEDGE_BLOB_READ_WRITE_TOKEN = token;
    process.env.VERCEL_ENV = 'preview';
    await assert.rejects(writeKnowledgeObject(file, bytes), /nije ispravno/);
    process.env.VERCEL_ENV = 'production';
    await assert.rejects(
        writeKnowledgeObject(file, Buffer.from('oops')),
        /Neispravna/,
    );

    await writeKnowledgeObject(file, bytes);
    await writeKnowledgeObject({ ...file, id: 'two' }, bytes);
    // Route the SDK's global fetch through the same offline MockAgent as uploads.
    t.mock.method(globalThis, 'fetch', fetch);
    const store = agent.get('https://fixture.private.blob.vercel-storage.com');
    const read = {
        path: `/${key}?cache=0`,
        headers: { authorization: `Bearer ${token}` },
    };
    store.intercept(read).reply(200, 'test');
    store.intercept(read).reply(200, 'oops');
    store.intercept(read).reply(404);
    assert.deepEqual(await readKnowledgeObject(file), bytes);
    await assert.rejects(readKnowledgeObject(file), /Provjera/);
    await assert.rejects(readKnowledgeObject(file), /nije dostupna/);
    agent.assertNoPendingInterceptors();
});
