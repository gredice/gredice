import type { NewYearRecap } from '@gredice/js/newYear';
import { NewYearRecapDialog } from '@packages/game/newYear/recap/NewYearRecapDialog';
import { sampleNewYearRecap } from '@packages/game/newYear/recap/newYearRecapSample';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState } from 'react';

const emptyStats: NewYearRecap['stats'] = {
    plantsSown: null,
    plantKinds: null,
    raisedBeds: null,
    harvests: null,
    waterings: null,
    weedings: null,
    careTasks: null,
    deliveries: null,
    pickups: null,
    photos: null,
    sunflowersEarned: null,
    activeDays: null,
    longestStreak: null,
    blocksPlaced: null,
    achievements: null,
    adventDays: null,
    suncokretQuestions: null,
    gardenLikes: null,
    communityEdits: null,
};

const emptyRecap: NewYearRecap = {
    ...sampleNewYearRecap,
    memberSince: '2026-12-20T10:00:00.000Z',
    topPlant: null,
    busiestMonth: null,
    stats: emptyStats,
};

function NewYearRecapStory({
    failed,
    recap,
}: {
    failed?: boolean;
    recap: NewYearRecap | null;
}) {
    const [open, setOpen] = useState(true);
    return (
        <div className="grid min-h-dvh place-items-center bg-[#0c1030] text-white">
            <button onClick={() => setOpen(true)} type="button">
                Otvori pregled godine
            </button>
            <NewYearRecapDialog
                failed={failed}
                onClose={() => setOpen(false)}
                onRetry={() => undefined}
                open={open}
                recap={recap}
            />
        </div>
    );
}

const meta = {
    title: 'packages/game/Modals/NewYearRecap',
    component: NewYearRecapStory,
    parameters: {
        layout: 'fullscreen',
        docs: {
            description: {
                component:
                    'The year of one person, shown after the New Year fireworks. Only what they did appears: a missing or zero number drops its fact, and a page without facts is skipped. The last page thanks them and makes a picture to share.',
            },
        },
    },
} satisfies Meta<typeof NewYearRecapStory>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Full: Story = { args: { recap: sampleNewYearRecap } };

export const Sparse: Story = {
    args: {
        recap: {
            ...emptyRecap,
            memberSince: '2026-08-20T10:00:00.000Z',
            stats: {
                ...emptyStats,
                plantsSown: 9,
                waterings: 3,
                activeDays: 21,
            },
        },
    },
};

export const Empty: Story = { args: { recap: emptyRecap } };

export const Loading: Story = { args: { recap: null } };

export const Failed: Story = { args: { failed: true, recap: null } };
