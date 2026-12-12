'use client';

import { Add, Channel, FileText } from '@gredice/ui/icons';
import { DropdownMenuItem } from '@gredice/ui/Menu';
import { SplitButton } from '@gredice/ui/SplitButton';
import { listHref } from '../../../../lib/utils/listQuery';
import { KnownPages } from '../../../../src/KnownPages';
import type { CmsListQuery } from './cmsListQuery';

export function CmsPageCreateDropdownButton({
    query,
}: {
    query: CmsListQuery;
}) {
    return (
        <SplitButton
            dropdownLabel="Odaberi vrstu CMS stranice"
            href={listHref(KnownPages.CmsPageCreate, query)}
            menuContent={
                <>
                    <DropdownMenuItem
                        href={listHref(KnownPages.CmsPageCreate, {
                            ...query,
                            template: 'blog',
                        })}
                        startDecorator={<FileText className="size-4" />}
                    >
                        Blog objava
                    </DropdownMenuItem>
                    <DropdownMenuItem
                        href={listHref(KnownPages.CmsPageCreate, {
                            ...query,
                            template: 'changelog',
                        })}
                        startDecorator={<Channel className="size-4" />}
                    >
                        Changelog zapis
                    </DropdownMenuItem>
                </>
            }
            size="md"
            startDecorator={<Add className="size-4 shrink-0" />}
        >
            Nova stranica
        </SplitButton>
    );
}
