import { NewsLink } from './NewsLink';

export function ChangelogTopicLink({ tag }: { tag: string }) {
    return (
        <NewsLink
            href={`/sto-je-novo?tag=${encodeURIComponent(tag)}`}
            className="inline-flex min-h-11 max-w-full items-center rounded-full border border-tertiary bg-card px-4 py-2 text-sm font-medium [overflow-wrap:anywhere] transition-colors hover:border-brand/40 hover:bg-brand/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
            {tag}
        </NewsLink>
    );
}
