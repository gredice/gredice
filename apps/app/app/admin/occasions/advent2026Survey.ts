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
            },
        },
        {
            key: 'fulfillment',
            title: 'Želiš li dostavu ili osobno preuzimanje?',
            description:
                'Za dostavu upiši ulicu i kućni broj, poštanski broj i mjesto u Hrvatskoj. Za osobno preuzimanje upiši „osobno preuzimanje” i nemoj unositi adresu.',
            type: 'long_text',
            required: true,
            settings: { type: 'long_text', maxLength: 300 },
        },
    ],
} satisfies SurveyDefinitionInput;
