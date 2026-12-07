import { getEntityTypes } from '@gredice/storage';
import { getDirectoryEntityJsonSchema } from '../../../lib/docs/openApiDocs';
import { directoryEntityTypesUri } from './catalog';

function parseEntityTypeName(uri: string) {
    const prefix = `${directoryEntityTypesUri}/`;
    if (!uri.startsWith(prefix)) return null;

    const segment = uri.slice(prefix.length);
    if (!segment || /[/?#]/.test(segment)) return null;

    try {
        const name = decodeURIComponent(segment);
        return name.includes('\0') || name === '.' || name === '..'
            ? null
            : name;
    } catch {
        return null;
    }
}

export async function readMcpResource(uri: string) {
    const entityTypeName = parseEntityTypeName(uri);
    const resource =
        uri === directoryEntityTypesUri
            ? await getEntityTypes()
            : entityTypeName
              ? await getDirectoryEntityJsonSchema(entityTypeName)
              : null;
    if (resource === null) return null;

    return {
        contents: [
            {
                uri,
                mimeType: 'application/json',
                text: JSON.stringify(resource),
            },
        ],
    };
}
