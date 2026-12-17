export const merchantReturnPolicy = {
    '@type': 'MerchantReturnPolicy',
    applicableCountry: 'HR',
    returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
    merchantReturnDays: 30,
    // Complaints concern a service. There is no physical return method.
    merchantReturnLink: 'https://www.gredice.com/povrati-i-povrat-novca',
    returnFees: 'https://schema.org/FreeReturn',
    refundType: [
        'https://schema.org/FullRefund',
        'https://schema.org/StoreCreditRefund',
    ],
} as const;
