import { FeedbackRow } from '@apps/app/app/admin/feedback/FeedbackRow';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const feedback = {
    id: '1',
    topic: 'Prikaz vrta',
    score: '1',
    comment: 'Sada mogu brzo pronaći svoje gredice.',
    createdAt: new Date('2026-10-19T13:40:00Z'),
    data: { preglednik: 'Firefox', zaslon: { širina: 390, visina: 844 } },
};

const meta = {
    title: 'apps/app/Admin/FeedbackRow',
    component: FeedbackRow,
    tags: ['autodocs'],
    decorators: [
        (Story) => (
            <ul className="w-[min(32rem,calc(100vw-5rem))]">
                <Story />
            </ul>
        ),
    ],
    parameters: {
        docs: {
            description: {
                component:
                    'Show an admin the comment and rating before revealing the technical context of a feedback report.',
            },
        },
    },
    args: { feedback },
} satisfies Meta<typeof FeedbackRow>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Unrated: Story = {
    args: { feedback: { ...feedback, score: null, data: null } },
};
export const LongComment: Story = {
    args: {
        feedback: {
            ...feedback,
            score: '-1',
            comment:
                'Nakon otvaranja fotografije više ne mogu odabrati polje u svojoj gredici. Moram ponovno otvoriti vrt kako bih nastavila sadnju.',
            data: { ...feedback.data, referenca: '1234567890'.repeat(10) },
        },
    },
};
