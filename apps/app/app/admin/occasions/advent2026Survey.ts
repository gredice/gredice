import type { SurveyDefinitionInput } from '@gredice/storage';
import { advent2026SurveyKey } from '@gredice/storage/adventPhysicalGiftSurveyContract';

export const advent2026Survey = {
    key: advent2026SurveyKey,
    title: 'Preuzimanje adventskog poklona 2026.',
    category: 'delivery',
    description:
        'Dogovor o dostavi u Hrvatskoj ili osobnom preuzimanju adventskog poklona.',
    introDescription:
        'Ostvario si pravo na fizički poklon otvaranjem svih 24 adventska polja. Reci nam kako ga želiš primiti. Dostavu u Hrvatskoj plaćaju Gredice. Za osobno preuzimanje javi nam se unaprijed.',
    thankYouDescription:
        'Javit ćemo se s uputama za dostavu ili osobno preuzimanje.',
    questions: [
        {
            key: 'name',
            title: 'Kako se zove primatelj poklona?',
            type: 'contact_info',
            required: true,
            settings: {
                type: 'contact_info',
                fields: ['first_name', 'last_name'],
                requireAll: true,
            },
        },
        {
            key: 'fulfillment',
            title: 'Želiš li dostavu ili osobno preuzimanje?',
            type: 'long_text',
            required: true,
            settings: {
                type: 'long_text',
                format: 'single_choice',
                options: ['Dostava u Hrvatskoj', 'Osobno preuzimanje'],
            },
        },
        ...(['street', 'postal_code', 'city'] as const).map((format) => ({
            key: format,
            title: {
                street: 'Ulica i kućni broj',
                postal_code: 'Poštanski broj',
                city: 'Mjesto',
            }[format],
            type: 'long_text' as const,
            required: true,
            settings: {
                type: 'long_text' as const,
                format,
                maxLength: format === 'postal_code' ? 5 : 150,
                showWhen: {
                    questionKey: 'fulfillment',
                    equals: 'Dostava u Hrvatskoj',
                },
            },
        })),
    ],
} satisfies SurveyDefinitionInput;
