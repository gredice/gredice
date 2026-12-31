'use client';

import { Alert } from '@gredice/ui/Alert';
import { Button } from '@gredice/ui/Button';
import { GentleSlide } from '@gredice/ui/GentleSlide';
import { Input } from '@gredice/ui/Input';
import { MailCheck, Warning } from '@gredice/ui/icons';
import { Row } from '@gredice/ui/Row';
import { Typography } from '@gredice/ui/Typography';
import { useActionState } from 'react';
import { PublicGardenIllustration } from '../components/visuals/PublicGardenIllustration';
import { newsletterSubscribe } from './actions';

export function NewsletterSignUp() {
    const [state, submitAction, isPending] = useActionState(
        newsletterSubscribe,
        null,
    );

    return (
        <div className="grid grid-cols-1 md:grid-cols-2">
            <div className="flex flex-col items-center justify-center">
                <PublicGardenIllustration
                    kind="newsletter"
                    size={320}
                    className="h-auto w-full max-w-80"
                />
            </div>
            <div className="flex flex-col gap-y-4 justify-center">
                <Typography level="h4" component="h2">
                    Javit ćemo ti se s najboljim savjetima i trikovima
                </Typography>
                <Typography level="body2" className="text-balance max-w-96">
                    Prijavi se na naš newsletter i ostani u toku s najnovijim
                    događanjima i zanimljivostima iz svijeta gredica.
                </Typography>
                <form action={submitAction}>
                    <label htmlFor="newsletter-email" className="sr-only">
                        E-mail adresa za newsletter
                    </label>
                    <Row spacing={2} className="mt-2">
                        <Input
                            id="newsletter-email"
                            name="email"
                            placeholder="Unesi svoju e-mail adresu"
                            variant="outlined"
                            className="basis-96 grow"
                            autoComplete="home email"
                            type="email"
                        />
                        <Button
                            type="submit"
                            variant="solid"
                            className="w-fit text-nowrap"
                            startDecorator={
                                <MailCheck className="size-5 mr-1 min-w-5" />
                            }
                            loading={isPending}
                        >
                            Prijavi se
                        </Button>
                    </Row>
                </form>
                {(state?.error || state?.success) && (
                    <div className="col-start-1 mt-1">
                        <GentleSlide
                            appear={(state?.error || state?.success) ?? false}
                            direction="down"
                            duration={150}
                        >
                            {state?.error && (
                                <Alert
                                    startDecorator={
                                        <Warning className="stroke-red-600" />
                                    }
                                >
                                    Greška prilikom prijave. Pokušaj ponovo.
                                </Alert>
                            )}
                            {state?.success && (
                                <Alert
                                    color="success"
                                    className="bg-green-700/5 border-green-950/20 text-green-950"
                                    startDecorator={<MailCheck />}
                                >
                                    Uspješna prijava. Javit ćemo ti se uskoro. ☺️
                                </Alert>
                            )}
                        </GentleSlide>
                    </div>
                )}
            </div>
        </div>
    );
}
