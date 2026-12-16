import { cx } from '@gredice/ui/utils';
import { type ChangeEvent, useRef } from 'react';
import { useFittedFontSize } from './useFittedFontSize';
import styles from './WoodenSign.module.css';
import {
    reflowWoodenSignDraft,
    undoExtraWoodenSignRow,
} from './woodenSignDraft';

/**
 * The inscription on the sign's face. `onChange` gets the text reflowed
 * into the sign's two rows, or exactly as typed while an input method is
 * still composing it.
 */
export function WoodenSignTextarea({
    onChange,
    readOnly,
    value,
}: {
    onChange: (value: string) => void;
    readOnly: boolean;
    value: string;
}) {
    const ref = useRef<HTMLTextAreaElement>(null);
    useFittedFontSize(ref, value);

    // The caret is placed together with the text: React sees the field
    // already holding the new value and leaves both alone.
    function write(
        textarea: HTMLTextAreaElement,
        next: string,
        caretStart: number,
        caretEnd = caretStart,
    ) {
        if (textarea.value !== next) {
            textarea.value = next;
            textarea.setSelectionRange(caretStart, caretEnd);
        }
    }

    function commit(textarea: HTMLTextAreaElement) {
        const reflowed = reflowWoodenSignDraft(
            textarea.value,
            textarea.selectionStart,
        );
        write(textarea, reflowed.value, reflowed.caret);
        onChange(reflowed.value);
    }

    function handleChange(event: ChangeEvent<HTMLTextAreaElement>) {
        const textarea = event.currentTarget;
        const { nativeEvent } = event;
        if (nativeEvent instanceof InputEvent) {
            if (
                nativeEvent.inputType === 'insertLineBreak' ||
                nativeEvent.inputType === 'insertParagraph'
            ) {
                const selection = undoExtraWoodenSignRow(
                    textarea.value,
                    value,
                    textarea.selectionStart,
                );
                if (selection) {
                    write(textarea, value, selection.start, selection.end);
                    return;
                }
            }
            if (nativeEvent.isComposing) {
                onChange(textarea.value);
                return;
            }
        }
        commit(textarea);
    }

    return (
        <>
            <label htmlFor="wooden-sign-message" className="sr-only">
                Tekst na drvenom natpisu
            </label>
            <textarea
                id="wooden-sign-message"
                name="woodenSignMessage"
                autoComplete="off"
                className={cx(styles.face, styles.text)}
                onChange={handleChange}
                onCompositionEnd={(event) => commit(event.currentTarget)}
                placeholder="MOJ VRT"
                readOnly={readOnly}
                ref={ref}
                rows={2}
                spellCheck={false}
                value={value}
                wrap="off"
            />
        </>
    );
}
