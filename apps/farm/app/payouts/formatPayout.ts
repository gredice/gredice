export function formatPayout(amount: number, currency: string) {
    return new Intl.NumberFormat('hr-HR', {
        style: 'currency',
        currency,
    }).format(amount);
}
