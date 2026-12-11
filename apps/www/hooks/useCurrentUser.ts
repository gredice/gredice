'use client';

import { publicCurrentUserQueryKey } from '@gredice/ui/PublicChrome';

export { type CurrentUser, useCurrentUser } from '@gredice/ui/PublicChrome';
export const currentUserQueryKey = publicCurrentUserQueryKey();
