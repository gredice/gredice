import AccountDeleteConfirmationTemplate, {
    type AccountDeleteConfirmationTemplateProps,
} from './delete-confirmation';

export function accountDeletionMessage(
    {
        accountId,
        accountLabel,
        email,
        gardenNames,
        hasOtherAccounts,
    }: Pick<
        AccountDeleteConfirmationTemplateProps,
        'email' | 'gardenNames' | 'hasOtherAccounts' | 'accountLabel'
    > & { accountId: string },
    token: string,
) {
    // The browser reads the fragment. The link credential stays out of
    // request paths, access logs and referrers.
    const link = new URL(
        '/racun/brisanje',
        process.env.GREDICE_GARDEN_APP_URL || 'https://vrt.gredice.com',
    );
    link.hash = new URLSearchParams({ token }).toString();
    return {
        from: 'suncokret@obavijesti.gredice.com',
        to: email,
        subject: 'Gredice - potvrda brisanja računa',
        template: AccountDeleteConfirmationTemplate({
            email,
            accountLabel,
            gardenNames,
            hasOtherAccounts,
            confirmLink: link.href,
        }),
        templateName: 'account-delete-confirmation',
        messageType: 'account',
        metadata: { accountId },
    };
}
