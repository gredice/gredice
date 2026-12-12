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
