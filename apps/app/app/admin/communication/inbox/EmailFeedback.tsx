import { Button } from '@gredice/ui/Button';
import { Success } from '@gredice/ui/icons';
import Link from 'next/link';
import { KnownPages } from '../../../../src/KnownPages';
import { useEmailDraft } from '../EmailDraftProvider';

export function EmailFeedback({ error }: { error?: string }) {
    const { fileError, setFileError, result } = useEmailDraft();
    return (
        <>
            {fileError && (
                <p
                    role="alert"
                    className="mb-3 text-sm text-red-700 dark:text-red-300"
                >
                    {fileError}{' '}
                    <Button
                        type="button"
                        variant="link"
                        size="sm"
                        onClick={() => setFileError(undefined)}
                    >
                        Nastavi bez novih priloga
                    </Button>
                </p>
            )}
            {error && (
                <p
                    role="alert"
                    className="mb-3 text-sm text-red-700 dark:text-red-300"
                >
                    {error}
                </p>
            )}
            {result &&
                (result.success ? (
                    <p
                        role="status"
                        className="mb-3 flex flex-wrap items-center gap-2 text-sm text-emerald-800 dark:text-emerald-300"
                    >
                        <Success className="size-4" /> Email je poslan.
                        <Link
                            href={
                                result.emailId
                                    ? KnownPages.CommunicationEmail(
                                          result.emailId,
                                      )
                                    : KnownPages.CommunicationEmails
                            }
                            className="font-medium underline"
                        >
                            Pogledaj poslano
                        </Link>
                    </p>
                ) : (
                    <p
                        role="alert"
                        className="mb-3 text-sm text-red-700 dark:text-red-300"
                    >
                        {result.error}{' '}
                        <Link
                            className="font-medium underline"
                            href={KnownPages.CommunicationEmails}
                        >
                            Provjeri status
                        </Link>
                    </p>
                ))}
        </>
    );
}
