import { Card, CardOverflow } from '@gredice/ui/Card';
import { Navigate } from '@gredice/ui/icons';
import { List } from '@gredice/ui/List';
import { ListItem } from '@gredice/ui/ListItem';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import type { Metadata } from 'next';

const title = 'Gredice API Documentation';
const description =
    'Browse the Gredice REST API and its OpenAPI references for plant directory, garden, account, and other resources.';

export const metadata: Metadata = {
    title,
    description,
    alternates: { canonical: 'https://api.gredice.com/' },
};

const apiReferences = [
    {
        label: 'Gredice Public API quickstart',
        href: 'https://www.gredice.com/docs',
    },
    { label: 'Gredice MCP server', href: 'https://www.gredice.com/mcp' },
    { label: '/api/mcp test console', href: '/test' },
    { label: '/api/auth', href: '/docs/auth' },
    { label: '/api/accounts', href: '/docs/accounts' },
    { label: '/api/users', href: '/docs/users' },
    { label: '/api/favorites', href: '/docs/favorites' },
    { label: '/api/directories', href: '/docs/directories' },
    { label: '/api/data', href: '/docs/data' },
    { label: '/api/gardens', href: '/docs/gardens' },
    { label: '/api/feedback', href: '/docs/feedback' },
    { label: '/api/occasions', href: '/docs/occasions' },
    { label: '/api/shopping-cart', href: '/docs/shopping-cart' },
    { label: '/api/checkout', href: '/docs/checkout' },
    { label: '/api/delivery', href: '/docs/delivery' },
    { label: '/api/notifications', href: '/docs/notifications' },
];

export default function Home() {
    return (
        <main className="p-4">
            <Stack spacing={4}>
                <Typography level="h3" component="h1" bold>
                    {title}
                </Typography>
                <Typography level="body2">{description}</Typography>
                <Card>
                    <CardOverflow>
                        <List variant="outlined">
                            {apiReferences.map(({ label, href }) => (
                                <ListItem
                                    key={label}
                                    variant="outlined"
                                    label={label}
                                    href={href}
                                    endDecorator={<Navigate />}
                                />
                            ))}
                        </List>
                    </CardOverflow>
                </Card>
            </Stack>
        </main>
    );
}
