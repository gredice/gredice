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

export async function updateGoogleCalendarSettingsAction() {
    return { success: true, message: 'Google kalendar je uspješno povezan.' };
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
