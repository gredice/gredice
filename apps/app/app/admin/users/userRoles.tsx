import { Fence, Security, Truck, User } from '@gredice/ui/icons';

export const userRoles = [
    {
        value: 'admin',
        label: 'Administrator',
        icon: <Security className="size-5" aria-hidden />,
    },
    {
        value: 'user',
        label: 'Korisnik',
        icon: <User className="size-5" aria-hidden />,
    },
    {
        value: 'farmer',
        label: 'Poljoprivrednik',
        icon: <Fence className="size-5" aria-hidden />,
    },
    {
        value: 'driver',
        label: 'Vozač dostave',
        icon: <Truck className="size-5" aria-hidden />,
    },
];

export function getUserRoleMeta(role: string) {
    return (
        userRoles.find((item) => item.value === role) ?? {
            label: role,
            icon: <User className="size-5" aria-hidden />,
        }
    );
}
