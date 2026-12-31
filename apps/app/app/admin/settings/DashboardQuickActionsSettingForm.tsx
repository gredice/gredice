'use client';

import { Button } from '@gredice/ui/Button';
import { Checkbox } from '@gredice/ui/Checkbox';
import { Input } from '@gredice/ui/Input';
import { Search } from '@gredice/ui/icons';
import { useActionState, useState } from 'react';
import { normalizeAdminNavSearch } from '../../../components/admin/navigation/adminNavModel';
import { SubmitButton } from '../../../components/shared/SubmitButton';
import {
    type DashboardQuickActionOption,
    getDefaultDashboardQuickActions,
    parseQuickActionId,
} from '../../../src/dashboardQuickActions';
import { updateDashboardQuickActionsAction } from '../../(actions)/dashboardSettingsActions';
import { SettingsCardBody } from './_components/SettingsCardBody';
import { SettingsCardFooter } from './_components/SettingsCardFooter';
import { SettingsFormMessage } from './_components/SettingsFormMessage';

type DashboardQuickActionsSettingFormProps = {
    options: DashboardQuickActionOption[];
    selectedActionIds: string[];
};

export function DashboardQuickActionsSettingForm({
    options,
    selectedActionIds,
}: DashboardQuickActionsSettingFormProps) {
    const [selectedIds, setSelectedIds] = useState(selectedActionIds);
    const [query, setQuery] = useState('');
    const [onlySelected, setOnlySelected] = useState(false);
    const [state, formAction, pending] = useActionState(
        updateDashboardQuickActionsAction,
        null,
    );

    const selected = options.filter((option) =>
        selectedIds.includes(option.id),
    );
    const search = normalizeAdminNavSearch(query);
    const matches = (onlySelected ? selected : options).filter((option) =>
        normalizeAdminNavSearch(option.label).includes(search),
    );
    const groups = [
        {
            title: 'Stranice',
            options: matches.filter(
                (option) => parseQuickActionId(option.id)?.type !== 'entity',
            ),
        },
        {
            title: 'Tipovi zapisa',
            options: matches.filter(
                (option) => parseQuickActionId(option.id)?.type === 'entity',
            ),
        },
    ].filter((group) => group.options.length > 0);

    function handleCheckedChange(optionId: string, checked: boolean) {
        setSelectedIds((current) =>
            checked
                ? [...current, optionId]
                : current.filter((id) => id !== optionId),
        );
    }

    return (
        <form action={formAction}>
            {/* Submit the complete selection in page order, even while filtering. */}
            {selected.map(({ id }) => (
                <input key={id} type="hidden" name="quickActions" value={id} />
            ))}
            <SettingsCardBody className="space-y-0 pt-0">
                <div className="sticky top-0 z-10 flex flex-col gap-2 bg-card py-4 @md/settings:flex-row">
                    <Input
                        type="search"
                        aria-label="Pretraži brze poveznice"
                        placeholder="Traži stranicu ili tip zapisa…"
                        autoComplete="off"
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter') event.preventDefault();
                        }}
                        startDecorator={
                            <Search
                                aria-hidden
                                className="ml-3 size-4 text-muted-foreground"
                            />
                        }
                        fullWidth
                    />
                    <Button
                        type="button"
                        variant={onlySelected ? 'solid' : 'outlined'}
                        aria-pressed={onlySelected}
                        className="shrink-0"
                        onClick={() => setOnlySelected(!onlySelected)}
                    >
                        Samo odabrane ({selected.length})
                    </Button>
                </div>
                <div className="space-y-4 [&_[role=checkbox]]:scroll-mt-32 [&_[role=checkbox]]:scroll-mb-28">
                    {groups.map((group) => (
                        <fieldset
                            key={group.title}
                            disabled={pending}
                            className="min-w-0"
                        >
                            <legend className="mb-2 text-sm font-medium text-muted-foreground">
                                {group.title}
                            </legend>
                            <div className="grid gap-1 @lg/settings:grid-cols-2 @3xl/settings:grid-cols-3">
                                {group.options.map((option) => {
                                    const inputId = `dashboard-quick-action-${option.id}`;

                                    return (
                                        <label
                                            key={option.id}
                                            htmlFor={inputId}
                                            title={option.description}
                                            className="flex min-h-10 min-w-0 cursor-pointer items-center gap-3 rounded-md border border-transparent px-3 py-2 text-sm hover:bg-muted/60 has-[[data-checked]]:border-primary/20 has-[[data-checked]]:bg-primary/5"
                                        >
                                            <Checkbox
                                                id={inputId}
                                                checked={selectedIds.includes(
                                                    option.id,
                                                )}
                                                disabled={pending}
                                                onCheckedChange={(checked) =>
                                                    handleCheckedChange(
                                                        option.id,
                                                        checked === true,
                                                    )
                                                }
                                            />
                                            <span className="min-w-0 wrap-anywhere">
                                                {option.label}
                                            </span>
                                        </label>
                                    );
                                })}
                            </div>
                        </fieldset>
                    ))}
                    {groups.length === 0 && (
                        <div className="space-y-2 py-6 text-center">
                            <p
                                role="status"
                                className="text-sm text-muted-foreground"
                            >
                                {onlySelected && selected.length === 0
                                    ? 'Nema odabranih poveznica.'
                                    : 'Nema poveznica za ovu pretragu.'}
                            </p>
                            <Button
                                type="button"
                                variant="outlined"
                                size="sm"
                                onClick={() => {
                                    setOnlySelected(false);
                                    setQuery('');
                                }}
                            >
                                Prikaži sve poveznice
                            </Button>
                        </div>
                    )}
                </div>
            </SettingsCardBody>
            <div className="sticky bottom-0 z-10 bg-card">
                <SettingsCardFooter>
                    <div className="min-w-0 space-y-1">
                        {selected.length === 0 && (
                            <p className="text-sm text-muted-foreground">
                                Bez odabira prikazuju se zadane poveznice (
                                {getDefaultDashboardQuickActions(options)
                                    .map((option) => option.label)
                                    .join(', ')}
                                ).
                            </p>
                        )}
                        <SettingsFormMessage state={state} />
                    </div>
                    <SubmitButton pendingLabel="Spremanje…">
                        Spremi brze poveznice
                    </SubmitButton>
                </SettingsCardFooter>
            </div>
        </form>
    );
}
