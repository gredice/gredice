import type { ModelMessage, TextStreamPart, ToolSet } from 'ai';

const genericErrorMessage =
    'Suncokret trenutačno ne može dovršiti radnju. Pokušaj ponovno.';

export class SuncokretToolError extends Error {
    constructor(readonly userMessage: string) {
        super(userMessage);
        this.name = 'SuncokretToolError';
    }

    // The SDK stringifies tool errors for the model. The UI uses userMessage.
    toString() {
        return this.userMessage;
    }
}

export function suncokretStreamErrorMessage(error: unknown) {
    return error instanceof SuncokretToolError
        ? error.userMessage
        : genericErrorMessage;
}

export function redactSuncokretToolErrors<TOOLS extends ToolSet>() {
    return new TransformStream<TextStreamPart<TOOLS>, TextStreamPart<TOOLS>>({
        transform(part, controller) {
            // The SDK records the transformed parts for both the next model
            // step and the UI stream. Redact before either sees the error.
            if (
                (part.type === 'tool-error' ||
                    (part.type === 'tool-call' && part.invalid)) &&
                !part.providerExecuted
            ) {
                controller.enqueue({
                    ...part,
                    // The SDK replaces malformed input with an object in
                    // model history. Keep the streamed tool call identical.
                    ...(part.type === 'tool-call' &&
                    typeof part.input !== 'object'
                        ? { input: {} }
                        : {}),
                    error: new SuncokretToolError(
                        suncokretStreamErrorMessage(part.error),
                    ),
                    toolMetadata: {
                        ...part.toolMetadata,
                        suncokretErrorRedacted: true,
                    },
                });
                return;
            }
            controller.enqueue(part);
        },
    });
}

export function redactSuncokretApprovalErrors(
    messages: ModelMessage[],
    initialMessageCount: number,
    safeErrors: ReadonlyMap<string, string>,
) {
    // The SDK appends results from prior approvals directly to the first
    // model step, before recording the transformed stream parts.
    return messages.map((message, index) => {
        if (index < initialMessageCount || message.role !== 'tool') {
            return message;
        }
        return {
            ...message,
            content: message.content.map((part) =>
                part.type === 'tool-result' && part.output.type === 'error-text'
                    ? {
                          ...part,
                          output: {
                              ...part.output,
                              value:
                                  safeErrors.get(part.toolCallId) ??
                                  genericErrorMessage,
                          },
                      }
                    : part,
            ),
        };
    });
}

export function repairSuncokretToolErrorHistory<
    Message extends { role: string; parts: Record<string, unknown>[] },
>(messages: Message[]): Message[] {
    let dropReasoning = false;
    return messages.map((message) => {
        if (message.role !== 'assistant') return message;

        let legacyErrorInStep = false;
        const parts = message.parts.flatMap((part) => {
            if (part.type === 'step-start') {
                dropReasoning ||= legacyErrorInStep;
                legacyErrorInStep = false;
            }
            const metadata = part.toolMetadata;
            const toolMetadata =
                typeof metadata === 'object' && metadata !== null
                    ? metadata
                    : {};
            if (
                part.state === 'output-error' &&
                typeof part.toolCallId === 'string' &&
                !part.providerExecuted &&
                !(
                    'suncokretErrorRedacted' in toolMetadata &&
                    toolMetadata.suncokretErrorRedacted === true
                )
            ) {
                legacyErrorInStep = true;
                return [
                    {
                        ...part,
                        ...(typeof part.input !== 'object'
                            ? { input: {} }
                            : {}),
                        toolMetadata: {
                            ...toolMetadata,
                            suncokretErrorRedacted: true,
                        },
                    },
                ];
            }
            // A legacy error changed the prefix for all reasoning generated
            // after the model saw that tool result.
            return dropReasoning &&
                (part.type === 'reasoning' || part.type === 'reasoning-file')
                ? []
                : [part];
        });
        dropReasoning ||= legacyErrorInStep;
        return { ...message, parts };
    });
}
