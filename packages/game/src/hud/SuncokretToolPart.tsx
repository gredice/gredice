import type { useChat } from '@ai-sdk/react';
import { GameToolsIcon } from '@gredice/ui/GameIcons';
import { Check, Close } from '@gredice/ui/icons';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import { sunflowerMascotArtwork } from '@gredice/ui/SunflowerVisuals';
import { Typography } from '@gredice/ui/Typography';
import Image from 'next/image';
import {
    GameCandyButton,
    GameMedallion,
} from '../shared-ui/game-pieces/GamePieces';
import styles from './SuncokretChat.module.css';
import {
    approvalId,
    debugJson,
    isToolApprovalRequested,
    toolActivityLabel,
    toolName,
    toolState,
} from './suncokretChatUtils';
export function SuncokretToolPart({
    addToolApprovalResponse,
    debug,
    part,
}: {
    addToolApprovalResponse: ReturnType<
        typeof useChat
    >['addToolApprovalResponse'];
    debug: boolean;
    part: Record<string, unknown>;
}) {
    const state = toolState(part);
    const requestedApproval = isToolApprovalRequested(part);
    const id = approvalId(part);
    const name = toolName(part);

    return (
        <div
            className={styles.toolCard}
            data-tone={requestedApproval ? 'sunflower' : undefined}
        >
            {requestedApproval ? (
                <GameMedallion tone="sunflower" size="sm">
                    <Image
                        src={sunflowerMascotArtwork}
                        alt=""
                        width={36}
                        height={36}
                        className={styles.mascotArt}
                    />
                </GameMedallion>
            ) : (
                <GameMedallion size="sm">
                    <GameToolsIcon />
                </GameMedallion>
            )}
            <div className="min-w-0 flex-1 text-xs">
                <Row justifyContent="space-between" className="gap-2">
                    <Stack spacing={0} className="min-w-0">
                        <Typography
                            level="body3"
                            className="font-extrabold text-inherit"
                        >
                            {requestedApproval
                                ? 'Suncokret treba potvrdu'
                                : toolActivityLabel(name)}
                        </Typography>
                        {requestedApproval && (
                            <Typography
                                level="body3"
                                className="font-semibold text-inherit opacity-80"
                            >
                                Prije promjene u vrtu ili košarici potvrdi
                                nastavak.
                            </Typography>
                        )}
                    </Stack>
                    {debug && (
                        <span className="rounded-sm bg-background px-1.5 py-0.5 text-[10px] uppercase tracking-normal text-muted-foreground">
                            {name} · {state}
                        </span>
                    )}
                </Row>
                {requestedApproval && id && (
                    <Row spacing={1.5} className="mt-2.5 flex-wrap">
                        <GameCandyButton
                            size="sm"
                            tone="grass"
                            startDecorator={<Check className="size-4" />}
                            onClick={() =>
                                addToolApprovalResponse({
                                    id,
                                    approved: true,
                                })
                            }
                        >
                            Dopusti
                        </GameCandyButton>
                        <GameCandyButton
                            size="sm"
                            tone="cream"
                            startDecorator={<Close className="size-4" />}
                            onClick={() =>
                                addToolApprovalResponse({
                                    id,
                                    approved: false,
                                })
                            }
                        >
                            Odustani
                        </GameCandyButton>
                    </Row>
                )}
                {debug && (
                    <details className="mt-2">
                        <summary className="cursor-pointer text-muted-foreground">
                            Detalji alata
                        </summary>
                        <pre className="mt-1 max-h-40 overflow-auto rounded-sm bg-background p-2 text-[11px]">
                            {debugJson(part)}
                        </pre>
                    </details>
                )}
            </div>
        </div>
    );
}
