'use client';

import { Input } from '@gredice/ui/Input';
import { useState } from 'react';
import {
    type OperationTaskDateField,
    operationTaskDateFromInput,
    operationTaskDateInputValue,
} from './operationTaskAdminModel';

export function OperationTaskDateInput({
    name,
    label,
    required,
    value,
    onValueChange,
}: OperationTaskDateField & {
    required: boolean;
    value: string | null;
    onValueChange: (value: string | null) => void;
}) {
    // 00:00 and 01:00 of a planned day can be the same moment. What the admin
    // types stays as it is until the value is changed from outside.
    const [typed, setTyped] = useState<{
        text: string;
        value: string | null;
    }>();

    return (
        <Input
            label={label}
            fullWidth
            type="datetime-local"
            step="1"
            // Without a range the browser takes a year of two or five digits.
            min="1900-01-01T00:00:00"
            max="9999-12-31T23:59:59"
            required={required}
            value={
                typed && typed.value === value
                    ? typed.text
                    : operationTaskDateInputValue(name, value)
            }
            onChange={(event) => {
                const text = event.target.value;
                const next = operationTaskDateFromInput(name, text);
                setTyped({ text, value: next });
                onValueChange(next);
            }}
        />
    );
}
