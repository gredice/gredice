import type { Ref } from 'react';
import { Button } from '../Button';
import { Card, CardContent, CardHeader, CardTitle } from '../Card';
import { Stack } from '../Stack';
import { Typography } from '../Typography';
import { cx } from '../utils';

export function SurveyStateCard({
    backHref,
    backLabel = 'Natrag',
    className,
    description,
    title,
    titleRef,
}: {
    backHref?: string;
    backLabel?: string;
    className?: string;
    description: string;
    title: string;
    /**
     * Makes the title focusable from code and hands it over, so a page that
     * replaces a focused form with this card can move focus to it.
     */
    titleRef?: Ref<HTMLHeadingElement>;
}) {
    return (
        <Card className={cx('mx-auto max-w-lg bg-background', className)}>
            <CardHeader>
                <CardTitle
                    className={titleRef ? 'outline-hidden' : undefined}
                    ref={titleRef}
                    tabIndex={titleRef ? -1 : undefined}
                >
                    {title}
                </CardTitle>
            </CardHeader>
            <CardContent>
                <Stack spacing={4}>
                    <Typography className="text-muted-foreground">
                        {description}
                    </Typography>
                    {backHref ? (
                        <Button href={backHref} variant="outlined">
                            {backLabel}
                        </Button>
                    ) : null}
                </Stack>
            </CardContent>
        </Card>
    );
}
