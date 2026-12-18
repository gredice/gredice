import { adviceLabel } from '@gredice/js/advice';
import { Typography } from '@gredice/ui/Typography';
import Link from 'next/link';
import { KnownPages } from '../../../src/KnownPages';

export function PlantFurtherReading() {
    return (
        <Typography level="body1" component="p">
            <Link className="underline" href={KnownPages.Sowing}>
                Kako naručiti sjetvu
            </Link>
            {' · '}
            <Link className="underline" href={KnownPages.CompanionPlanting}>
                Biljni susjedi
            </Link>
            {' · '}
            <Link className="underline" href={KnownPages.Advice}>
                {adviceLabel}
            </Link>
        </Typography>
    );
}
