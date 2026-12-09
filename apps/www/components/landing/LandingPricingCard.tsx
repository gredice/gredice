import { NavigatingButton } from '@gredice/ui/NavigatingButton';
import { getOperationCoverImageUrl } from '@gredice/ui/OperationImage';
import { Typography } from '@gredice/ui/Typography';
import Image from 'next/image';
import type { ReactNode } from 'react';

export function LandingPricingCard({
    title,
    image,
    fromPrice,
    price,
    description,
    href,
    linkLabel,
    children,
}: {
    title: string;
    /** Public path of an illustrated asset; decorative, the title names it. */
    image: string;
    fromPrice?: boolean;
    price: string;
    description: ReactNode;
    href: string;
    linkLabel: string;
    children: ReactNode;
}) {
    return (
        <div className="landing-price-card">
            <div aria-hidden className="landing-price-image">
                <Image
                    alt=""
                    src={getOperationCoverImageUrl(image)}
                    width={112}
                    height={112}
                />
            </div>
            <Typography
                level="h5"
                component="h3"
                className="text-base font-medium"
            >
                {title}
            </Typography>
            <p className="landing-price-value">
                {fromPrice ? (
                    <span className="text-secondary-foreground">od</span>
                ) : null}
                <strong>{price}</strong>
            </p>
            <Typography level="body2">{description}</Typography>
            <ul>{children}</ul>
            {/* mt-auto keeps the links on one line across cards of uneven height. */}
            <NavigatingButton
                variant="link"
                color="brand"
                className="mt-auto w-fit pt-2"
                href={href}
            >
                {linkLabel}
            </NavigatingButton>
        </div>
    );
}
