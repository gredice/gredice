import { unwrapSchema } from '@gredice/js/jsonSchema';
import { camelToSentenceCase } from '@gredice/js/strings';
import { Card } from '@gredice/ui/Card';
import { Skeleton } from '@gredice/ui/Skeleton';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import dynamic from 'next/dynamic';
import { type ComponentType, useState } from 'react';
import type { AttributeInputProps } from '../AttributeInputProps';
import { BarcodeInput } from './BarcodeInput';
import { BooleanInput } from './BooleanInput';
import { NumberInput } from './NumberInput';
import { TextInput } from './TextInput';

const MarkdownInput = dynamic(
    () =>
        import('./MarkdownInput').then((mod) => ({
            default: mod.MarkdownInput,
        })),
    {
        ssr: false,
        loading: () => <Skeleton className="w-full h-40" />,
    },
);

export function JsonInput({
    value,
    onChange,
    schema,
    presentation = 'default',
}: AttributeInputProps) {
    const [inputValue, setInputValue] = useState<Record<string, unknown>>(
        !value?.length ? {} : JSON.parse(value ?? '{}'),
    );

    const handleOnChange = (newValue: Record<string, unknown>) => {
        setInputValue(newValue);
        onChange(JSON.stringify(newValue));
    };

    const schemaUnwrapped =
        typeof schema === 'string'
            ? unwrapSchema(schema ?? '')
            : (schema ?? {});

    const content = (
        <Stack spacing={2}>
            {Object.keys(schemaUnwrapped).map((key) => {
                let InputComponent: ComponentType<AttributeInputProps> =
                    TextInput;
                if (schemaUnwrapped[key] === 'string') {
                    InputComponent = TextInput;
                } else if (schemaUnwrapped[key] === 'number') {
                    InputComponent = NumberInput;
                } else if (schemaUnwrapped[key] === 'boolean') {
                    InputComponent = BooleanInput;
                } else if (schemaUnwrapped[key] === 'markdown') {
                    InputComponent = MarkdownInput;
                } else if (schemaUnwrapped[key] === 'barcode') {
                    InputComponent = BarcodeInput;
                } else if (typeof schemaUnwrapped[key] === 'object') {
                    InputComponent = JsonInput;
                } else {
                    return (
                        <Typography
                            key={key}
                            level="body2"
                            className="bg-red-600 text-white rounded-md p-4"
                        >
                            Type {typeof schemaUnwrapped[key]} not supported
                        </Typography>
                    );
                }

                return (
                    <Stack spacing={1} key={key}>
                        <Typography level="body2">
                            {camelToSentenceCase(key)}
                        </Typography>
                        <InputComponent
                            value={
                                // An emptied field holds null, which must not show as text.
                                typeof inputValue[key] === 'string' ||
                                inputValue[key] === null
                                    ? inputValue[key]
                                    : JSON.stringify(inputValue[key])
                            }
                            onChange={(newValue: string | null) => {
                                handleOnChange({
                                    ...inputValue,
                                    [key]: newValue,
                                });
                            }}
                            presentation={presentation}
                        />
                    </Stack>
                );
            })}
        </Stack>
    );

    if (presentation === 'list-item') {
        return content;
    }

    return <Card>{content}</Card>;
}
