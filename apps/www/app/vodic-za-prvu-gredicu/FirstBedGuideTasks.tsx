import { firstRaisedBedTutorialTasks } from '@gredice/js/raisedBedTutorial';
import { Mobile, ShoppingCart, Sprout } from '@gredice/ui/icons';
import { Typography } from '@gredice/ui/Typography';
import { LandingSectionHeader } from '../../components/landing/LandingSectionHeader';
import { TimelineStep } from '../../components/shared/TimelineStep';
import { FirstBedGuideTaskSteps } from './FirstBedGuideTaskSteps';

/** The task that turns the proposed plan into a real order. */
const confirmationTaskId = 'confirm-cart';

/** Where in the app a task is done; the rest happen in the onboarding guide. */
function taskPlace(taskId: string) {
    if (taskId === confirmationTaskId) {
        return { label: 'Košara', icon: <ShoppingCart aria-hidden /> };
    }
    if (taskId === 'customize-empty-fields') {
        return {
            label: 'Prikaz gredice izbliza',
            icon: <Sprout aria-hidden />,
        };
    }
    return { label: 'Uvodni vodič', icon: <Mobile aria-hidden /> };
}

/** Every task of the in-app onboarding guide, as a numbered timeline. */
export function FirstBedGuideTasks() {
    return (
        <section
            aria-labelledby="first-bed-guide-tasks-title"
            className="py-14 sm:py-20"
        >
            <div className="flex flex-col gap-10">
                <LandingSectionHeader
                    id="first-bed-guide-tasks-title"
                    eyebrow="Korak-po-korak upute"
                    title={
                        <>
                            Od prijedloga{' '}
                            <span className="text-brand">
                                do prvog plana sadnje.
                            </span>
                        </>
                    }
                />

                <ol
                    aria-label="Zadaci uvodnog vodiča"
                    className="flex flex-col"
                >
                    {firstRaisedBedTutorialTasks.map((task, index) => {
                        const place = taskPlace(task.id);
                        const isConfirmation = task.id === confirmationTaskId;

                        return (
                            <TimelineStep
                                key={task.id}
                                id={task.id}
                                step={index + 1}
                                actor={place.label}
                                actorIcon={place.icon}
                                highlighted={isConfirmation}
                                earth={isConfirmation}
                                title={task.title}
                                media={
                                    <FirstBedGuideTaskSteps
                                        steps={task.steps}
                                    />
                                }
                                showConnector={
                                    index <
                                    firstRaisedBedTutorialTasks.length - 1
                                }
                            >
                                <Typography
                                    level="body1"
                                    className="text-pretty"
                                >
                                    {task.shortDescription}
                                </Typography>
                                <Typography
                                    level="body1"
                                    secondary
                                    className="text-pretty"
                                >
                                    {task.guideDescription}
                                </Typography>
                            </TimelineStep>
                        );
                    })}
                </ol>
            </div>
        </section>
    );
}
