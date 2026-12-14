import { Button } from '@gredice/ui/Button';
import { useState } from 'react';
import { useEmailDraft } from '../EmailDraftProvider';
import { EmailRecipients } from './EmailRecipients';
import { type EmailFields, recipientLabels } from './emailForm';

const extraFields = ['cc', 'bcc'] as const;

export function EmailAddressFields({
    disabled,
    onChange,
    invalidField,
}: {
    disabled: boolean;
    onChange: (value: Partial<EmailFields>) => void;
    invalidField?: keyof EmailFields;
}) {
    const { draft } = useEmailDraft();
    const [open, setOpen] = useState({
        cc: Boolean(draft.cc),
        bcc: Boolean(draft.bcc),
    });
    return (
        <fieldset disabled={disabled} className="min-w-0">
            <EmailRecipients
                name="to"
                value={draft.to}
                invalid={invalidField === 'to'}
                onChange={(to) => onChange({ to })}
            >
                <div className="flex gap-0.5 pt-0.5 empty:hidden">
                    {extraFields.map(
                        (name) =>
                            !open[name] && (
                                <Button
                                    key={name}
                                    variant="plain"
                                    size="sm"
                                    type="button"
                                    className="px-2"
                                    onClick={() => {
                                        setOpen((fields) => ({
                                            ...fields,
                                            [name]: true,
                                        }));
                                        requestAnimationFrame(() =>
                                            document
                                                .getElementById(name)
                                                ?.focus(),
                                        );
                                    }}
                                >
                                    {recipientLabels[name]}
                                </Button>
                            ),
                    )}
                </div>
            </EmailRecipients>
            {extraFields.map(
                (name) =>
                    open[name] && (
                        <EmailRecipients
                            key={name}
                            name={name}
                            value={draft[name]}
                            invalid={invalidField === name}
                            onChange={(value) => onChange({ [name]: value })}
                        />
                    ),
            )}
        </fieldset>
    );
}
