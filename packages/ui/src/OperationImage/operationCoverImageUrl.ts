const operationCoverPath =
    /^(?:https:\/\/www\.gredice\.com)?\/assets\/operation-icons\/((?:illustrated\/)?[A-Za-z][A-Za-z0-9_-]*\.webp)$/u;

const operationCoverFiles = new Set(
    process.env.NEXT_PUBLIC_OPERATION_COVER_FILES?.split(','),
);

export function getOperationCoverImageUrl(src: string) {
    const file = operationCoverPath.exec(src)?.[1];
    const version = process.env.NEXT_PUBLIC_OPERATION_COVER_VERSION;
    return file && operationCoverFiles.has(file) && version
        ? `${src}?v=${version}`
        : src;
}
