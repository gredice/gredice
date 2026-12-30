import { CalendarDays, Mail } from '@gredice/ui/icons';
import { Typography } from '@gredice/ui/Typography';
import Image from 'next/image';
import mailbox from '../assets/NewsMailbox.webp';
import calendar from '../assets/WeeklyCalendar.webp';

export function NewsArchiveHero({ weekly = false }: { weekly?: boolean }) {
    const Icon = weekly ? CalendarDays : Mail;
    return (
        <header className="grid grid-cols-[minmax(0,1fr)_6rem] items-center gap-3 pt-5 min-[375px]:grid-cols-[minmax(0,1fr)_7rem] sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] sm:gap-6 lg:pt-8">
            <div className="contents sm:flex sm:flex-col sm:items-start sm:gap-4">
                <span className="col-span-full inline-flex w-fit items-center gap-2 rounded-full border border-amber-300/70 bg-amber-100 px-3 py-1.5 text-sm font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
                    <Icon aria-hidden className="size-4" />
                    {weekly ? 'Dnevnik promjena' : 'Blog i tjedni pregledi'}
                </span>
                <Typography
                    level="h1"
                    className="col-span-full text-3xl leading-tight sm:text-4xl lg:text-5xl xl:text-6xl"
                >
                    {weekly ? 'Što je novo?' : 'Novosti iz Gredica'}
                </Typography>
                <Typography
                    level="body1"
                    secondary
                    className="max-w-xl text-pretty text-base leading-relaxed sm:text-lg"
                >
                    {weekly
                        ? 'Prati nove mogućnosti i poboljšanja u Gredicama iz tjedna u tjedan.'
                        : 'Priče s farme, savjeti za uzgoj i novosti iz digitalnog vrta.'}
                </Typography>
            </div>
            <Image
                src={weekly ? calendar : mailbox}
                alt=""
                preload
                unoptimized
                className="h-auto w-full justify-self-center sm:max-w-64 lg:max-w-80"
            />
        </header>
    );
}
