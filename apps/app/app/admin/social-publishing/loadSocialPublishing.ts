import 'server-only';

import { listSocialAccounts, listSocialPosts } from '@gredice/storage';
import { publishingAccount } from './publishingModel';

// Both admin routes read the same snapshot. Project the posts for the active
// view on the server before passing anything to a client component.
export async function loadSocialPublishing() {
    const [accounts, posts] = await Promise.all([
        listSocialAccounts(),
        listSocialPosts(),
    ]);
    return { accounts: accounts.map(publishingAccount), posts };
}
