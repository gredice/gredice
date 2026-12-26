const operationCoverPath =
    /^(?:https:\/\/www\.gredice\.com)?\/assets\/operation-icons\/((?:illustrated\/)?[A-Za-z][A-Za-z0-9_-]*\.webp)$/u;

const operationCoverFiles = new Set(
    process.env.NEXT_PUBLIC_OPERATION_COVER_FILES?.split(','),
);

export function getOperationCoverImageUrl(src: string) {
    const file = operationCoverPath.exec(src)?.[1];
    const version = process.env.NEXT_PUBLIC_OPERATION_COVER_VERSION;
    if (!file || !operationCoverFiles.has(file) || !version) {
        return src;
    }

    // Only WWW serves these assets locally. Its optimizer can reuse the
    // content hash instead of revalidating an absolute URL over HTTP.
    const source =
        process.env.NEXT_PUBLIC_LOCAL_OPERATION_COVERS === 'true'
            ? `/assets/operation-icons/${file}`
            : src;
    return `${source}?v=${version}`;
}
