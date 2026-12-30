import { Button } from '@gredice/ui/Button';
import { Input } from '@gredice/ui/Input';
import { Add, Remove } from '@gredice/ui/icons';
import { Row } from '@gredice/ui/Row';
import { useId, useState } from 'react';
import type { AttributeInputProps } from '../AttributeInputProps';
import { attributeUnitDecorator } from './AttributeUnitDecorator';
import { parseNumberText, stepNumberText } from './numberText';

export function NumberInput({
    value,
    onChange,
    attributeDefinition,
}: AttributeInputProps) {
    const [inputValue, setInputValue] = useState<string>(value || '');
    const [isEdited, setIsEdited] = useState(false);
    const [showsError, setShowsError] = useState(false);
    const errorId = useId();

    const number = parseNumberText(inputValue);
    const isNotNumber = number === null && inputValue.trim().length > 0;

    const save = (newValue: string | null) => {
        setInputValue(newValue ?? '');
        setIsEdited(true);
        onChange(newValue);
    };

    const handleBlur = () => {
        // Leaving a field nobody edited must not change or report an old value.
        if (!isEdited) {
            return;
        }

        if (isNotNumber) {
            setShowsError(true);
        } else {
            save(number);
        }
    };

    const handleStep = (direction: 1 | -1) => {
        if (isNotNumber) {
            setShowsError(true);
        } else {
            save(stepNumberText(number ?? '0', direction));
        }
    };

    return (
        <div>
            <Row className="items-stretch">
                <Button
                    aria-label="Smanji"
                    className="rounded-r-none h-auto border-r-0"
                    variant="outlined"
                    type="button"
                    onClick={() => handleStep(-1)}
                >
                    <Remove className="size-4" />
                </Button>
                <Input
                    aria-describedby={showsError ? errorId : undefined}
                    aria-invalid={showsError}
                    aria-label={attributeDefinition?.label}
                    className="w-28 rounded-none"
                    inputMode="decimal"
                    placeholder={'NA'}
                    value={inputValue}
                    onChange={(e) => {
                        setInputValue(e.target.value);
                        setIsEdited(true);
                        setShowsError(false);
                    }}
                    onBlur={handleBlur}
                    endDecorator={attributeUnitDecorator(
                        attributeDefinition?.unit,
                    )}
                />
                <Button
                    aria-label="Povećaj"
                    className="rounded-l-none h-auto border-l-0"
                    variant="outlined"
                    type="button"
                    onClick={() => handleStep(1)}
                >
                    <Add className="size-4" />
                </Button>
            </Row>
            {showsError ? (
                <p
                    id={errorId}
                    className="mt-1 text-sm text-red-600"
                    role="alert"
                >
                    Upiši broj, npr. 12 ili 1,5. Vrijednost nije spremljena.
                </p>
            ) : null}
        </div>
    );
}
