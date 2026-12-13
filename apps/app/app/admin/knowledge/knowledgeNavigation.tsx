'use server';

import { createHash } from 'node:crypto';
import { listKnowledge } from '@gredice/storage';
import type { ReactNode } from 'react';
import { auth } from '../../../lib/auth/auth';
import { searchKnowledge } from './actions';
import { KnowledgeNavPreview } from './KnowledgeNavPreview';

// Called only when opening this module from another admin page. Recheck
// membership on each request and keep the outline scoped to one section.
export async function loadKnowledgeNavigation(): Promise<ReactNode> {
    const { userId } = await auth(['admin']);
    const { sections, items } = await listKnowledge({ userId, admin: true });
    const section =
        sections.find((s) => items.some((item) => item.sectionId === s.id)) ??
        sections[0];
    if (!section) return null;
    const preferenceScope = createHash('sha256')
        .update(JSON.stringify([userId, section.id]))
        .digest('hex');
    return (
        <KnowledgeNavPreview
            section={section}
            sections={sections}
            rows={items.filter((item) => item.sectionId === section.id)}
            preferenceScope={preferenceScope}
            searchAction={searchKnowledge}
        />
    );
}
