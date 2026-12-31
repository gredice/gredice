export async function newsletterSubscribe(
    _previousState: unknown,
    formData: FormData,
) {
    return formData.get('email') === 'vrtlar@example.com'
        ? { success: true }
        : { error: true };
}
