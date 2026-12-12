import type { SelectCmsPage } from '@gredice/storage';
import { Button } from '@gredice/ui/Button';
import { cmsImageObjectPosition } from '@gredice/ui/cms';
import { List, ListItem } from '@gredice/ui/List';
import { LocalDateTime } from '@gredice/ui/LocalDateTime';
import { Typography } from '@gredice/ui/Typography';
import Image from 'next/image';
import { NoDataPlaceholder } from '../../../../components/shared/placeholders/NoDataPlaceholder';
import { listHref } from '../../../../lib/utils/listQuery';
import { KnownPages } from '../../../../src/KnownPages';
import { CmsPageStateChip } from './CmsPageStateChip';
import type { CmsListQuery } from './cmsListQuery';

function pageDate(page: SelectCmsPage) {
    return page.state === 'published' && page.publishedAt
        ? page.publishedAt
        : page.updatedAt;
}

function contentKindLabel(page: SelectCmsPage) {
    switch (page.contentKind) {
        case 'blog':
            return 'Blog';
        case 'changelog':
            return 'Changelog';
        default:
            return 'Stranica';
    }
}

export function CmsPagesTable({
    pages,
    query,
}: {
    pages: SelectCmsPage[];
    query?: CmsListQuery;
}) {
    const sortedPages = [...pages].sort(
        (a, b) =>
            new Date(pageDate(b)).getTime() - new Date(pageDate(a)).getTime() ||
            b.id - a.id,
    );

    if (pages.length === 0) {
        return (
            <div className="flex flex-col items-center gap-2 p-4">
                <NoDataPlaceholder>Nema stranica za prikaz.</NoDataPlaceholder>
                {(query?.q || query?.state || query?.kind) && (
                    <Button
                        size="sm"
                        href={KnownPages.CmsPages}
                        variant="outlined"
                    >
                        Prikaži sve stranice
                    </Button>
                )}
            </div>
        );
    }

    return (
        <List className="divide-y" spacing={0}>
            {sortedPages.map((page) => (
                <ListItem
                    key={page.id}
                    href={listHref(
                        KnownPages.CmsPageEdit(page.id),
                        query ?? {},
                    )}
                    className="rounded-none px-3 py-3 hover:bg-muted/40 sm:px-4"
                    startDecorator={
                        page.metaImageUrl ? (
                            <span className="h-10 w-16 shrink-0 overflow-hidden rounded-md border bg-muted">
                                <Image
                                    alt=""
                                    className="size-full object-cover"
                                    decoding="async"
                                    height={40}
                                    loading="lazy"
                                    src={page.metaImageUrl}
                                    style={{
                                        objectPosition: cmsImageObjectPosition(
                                            page.metaImagePoiX,
                                            page.metaImagePoiY,
                                        ),
                                    }}
                                    width={64}
                                />
                            </span>
                        ) : undefined
                    }
                    label={
                        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="min-w-0 [overflow-wrap:anywhere]">
                                <Typography
                                    component="span"
                                    className="block"
                                    semiBold
                                >
                                    {page.title}
                                </Typography>
                                <Typography
                                    level="body3"
                                    component="span"
                                    className="block text-muted-foreground"
                                >
                                    /{page.slug}
                                </Typography>
                            </div>
                            <div className="flex min-w-0 flex-wrap items-center gap-2 sm:justify-end">
                                <Typography
                                    level="body3"
                                    component="span"
                                    className="whitespace-nowrap text-muted-foreground"
                                >
                                    {contentKindLabel(page)}
                                </Typography>
                                <CmsPageStateChip state={page.state} />
                                <Typography
                                    level="body3"
                                    component="span"
                                    className="whitespace-nowrap text-muted-foreground"
                                >
                                    {page.state === 'published' &&
                                    page.publishedAt
                                        ? 'Objavljeno'
                                        : 'Uređeno'}{' '}
                                    <LocalDateTime time={false}>
                                        {pageDate(page)}
                                    </LocalDateTime>
                                </Typography>
                            </div>
                        </div>
                    }
                />
            ))}
        </List>
    );
}
