import { parseSelection } from '@gredice/ui/TableFilter/model';
import { normalizeAdminNavSearch } from '../../components/admin/navigation/adminNavModel';
import { type ListSearchParams, listValue } from './listQuery';

type Member = {
    id: string;
    displayName: string | null;
    userName: string;
    role: string;
};

export function memberQuery(params: ListSearchParams) {
    return {
        q: listValue(params.q).trim(),
        role: listValue(params.role),
        from: listValue(params.from),
    };
}

export function recordSearch(term: string, role = '') {
    const query = normalizeAdminNavSearch(term);
    const id = query.replace(/^#/, '');
    const matchesId = (value: string) =>
        Boolean(id && normalizeAdminNavSearch(value).includes(id));
    const roles = parseSelection(role);
    const matchesRole = (user: Member) =>
        !roles.values.length ||
        roles.values.includes(user.role) !== roles.excluded;

    function matchesUser(user: Member) {
        return (
            matchesRole(user) &&
            (!query ||
                matchesId(user.id) ||
                [user.displayName, user.userName].some(
                    (value) =>
                        value && normalizeAdminNavSearch(value).includes(query),
                ))
        );
    }
    function matchesAccount(account: {
        id: string;
        accountUsers: { user: Member }[];
    }) {
        if (!query || matchesId(account.id)) {
            return (
                !roles.values.length ||
                account.accountUsers.some(({ user }) => matchesRole(user))
            );
        }
        // A role and a name must describe the same member of a shared account.
        return account.accountUsers.some(({ user }) => matchesUser(user));
    }
    return { matchesAccount, matchesUser };
}
