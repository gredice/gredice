export async function updateDashboardQuickActionsAction(
    _state: unknown,
    formData: FormData,
) {
    document.documentElement.dataset.savedQuickActions = JSON.stringify(
        formData.getAll('quickActions'),
    );
    return { success: true, message: 'Brze poveznice su uspješno spremljene.' };
}

export async function updateAdminGeneralSettingsAction() {
    return { success: true, message: 'Postavke su spremljene.' };
}

export async function updateGoogleCalendarSettingsAction(
    _state: unknown,
    data: FormData,
) {
    document.documentElement.dataset.savedCalendar = JSON.stringify({
        fields: [...data.keys()].sort(),
        hasKey: Boolean(data.get('privateKey')),
        hasFile: [...data.values()].some((value) => value instanceof File),
    });
    return {
        success: true,
        message: 'Postavke Google kalendara su spremljene.',
    };
}

export async function saveSocialAccountAction(
    _state: unknown,
    formData: FormData,
) {
    if (
        !formData.get('defaultDestination') &&
        !formData.get('allowedDestinations')
    ) {
        return {
            ok: false,
            message:
                'Unesite zadano odredište ili barem jedno dopušteno odredište.',
        };
    }
    document.documentElement.dataset.savedSocialAccount = JSON.stringify(
        Object.fromEntries(formData),
    );
    return {
        ok: true,
        message: 'Račun je spremljen.',
        accountId: Number(formData.get('id') ?? 42),
        provider: formData.get('provider'),
    };
}

export async function checkSocialSetupAction(
    provider: string,
    _key: string,
    destination: string,
) {
    return {
        enabled: true,
        missing: provider === 'whatsapp' ? [['PHONE_NUMBER_ID']] : [],
        shared: false,
        destinations: 'allowed',
        privateTikTok: false,
        method: provider === 'tiktok' ? 'buffer' : null,
        buffer:
            provider === 'tiktok'
                ? destination === '@odspojen'
                    ? {
                          ok: false,
                          message: 'Ponovno poveži TikTok kanal u Bufferu.',
                      }
                    : {
                          ok: true,
                          message: 'TikTok kanal povezan je s Bufferom.',
                      }
                : null,
    };
}
