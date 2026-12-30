import type { NewsListItem } from '../lib/news';
import { changelogIcons } from '../lib/newsArtwork';

export function ChangelogArtwork({ entry }: { entry: NewsListItem }) {
    const [Main, Left, Right] = changelogIcons(entry);

    return (
        <span
            aria-hidden
            className="flex items-end justify-center self-center drop-shadow-sm"
        >
            {Left && (
                <Left className="-mr-6 size-20 -rotate-12 sm:-mr-9 sm:size-28" />
            )}
            <Main className="relative size-36 sm:size-52 xl:size-60" />
            {Right && (
                <Right className="relative -ml-6 size-20 rotate-12 sm:-ml-9 sm:size-28" />
            )}
        </span>
    );
}
