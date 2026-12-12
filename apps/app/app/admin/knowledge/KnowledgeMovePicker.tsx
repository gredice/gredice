import { Button } from '@gredice/ui/Button';
import { ButtonGroup, buttonGroupItemClassName } from '@gredice/ui/ButtonGroup';
import { Input } from '@gredice/ui/Input';
import { FileText, Home, Search } from '@gredice/ui/icons';
import { Modal } from '@gredice/ui/Modal';
import { useState } from 'react';
import { normalizeAdminNavSearch } from '../../../components/admin/navigation/adminNavModel';
import type { Summary } from './knowledgeModel';
import type { Placement } from './useKnowledgeTreeMove';

export function KnowledgeMovePicker({
    source,
    rows,
    targets,
    siblings,
    error,
    pending,
    onMove,
    onClose,
}: {
    source: Summary;
    rows: Summary[];
    targets: Summary[];
    siblings: Summary[];
    error: string;
    pending: boolean;
    onMove: (target: string | null, placement?: Placement) => void;
    onClose: () => void;
}) {
    const [placement, setPlacement] = useState<Placement>('inside');
    const inside = placement === 'inside';
    const positions: { value: Placement; label: string }[] = [
        { value: 'inside', label: 'Unutar' },
        { value: 'before', label: 'Ispred' },
        { value: 'after', label: 'Iza' },
    ];
    const [search, setSearch] = useState('');
    const query = normalizeAdminNavSearch(search);
    const byId = new Map(rows.map((r) => [r.id, r]));
    const candidates = (inside ? targets : siblings).filter((row) =>
        normalizeAdminNavSearch(row.title).includes(query),
    );
    return (
        <Modal
            open
            title="Premjesti stranicu"
            className="ph-no-capture max-w-md space-y-3"
            onOpenChange={(open) => {
                if (!open && !pending) onClose();
            }}
            dismissible={!pending}
        >
            <h2 className="pr-8 text-base font-semibold [overflow-wrap:anywhere]">
                Premjesti · {source.title}
            </h2>
            {siblings.length > 0 && (
                <ButtonGroup legend="Položaj stranice">
                    {positions.map(({ value, label }) => (
                        <Button
                            key={value}
                            className={buttonGroupItemClassName()}
                            size="sm"
                            variant={placement === value ? 'solid' : 'plain'}
                            aria-pressed={placement === value}
                            disabled={pending}
                            onClick={() => setPlacement(value)}
                        >
                            {label}
                        </Button>
                    ))}
                </ButtonGroup>
            )}
            <Input
                type="search"
                fullWidth
                label={
                    inside
                        ? 'Pronađi nadređenu stranicu'
                        : 'Pronađi susjednu stranicu'
                }
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                startDecorator={<Search className="ml-3 size-4" />}
            />
            <div className="max-h-[45vh] overflow-y-auto">
                {inside && source.parentId && (
                    <button
                        type="button"
                        disabled={pending}
                        className="flex w-full items-center gap-2 rounded-md p-2 text-sm font-medium hover:bg-muted"
                        onClick={() => onMove(null)}
                    >
                        <Home className="size-4" /> Glavna razina
                    </button>
                )}
                {candidates.map((row) => {
                    const parent = row.parentId && byId.get(row.parentId);
                    return (
                        <button
                            key={row.id}
                            type="button"
                            disabled={pending}
                            className="flex w-full items-center gap-2 rounded-md p-2 text-left text-sm hover:bg-muted"
                            onClick={() => onMove(row.id, placement)}
                        >
                            <FileText className="size-4 shrink-0" />
                            <span className="min-w-0 [overflow-wrap:anywhere]">
                                {row.title}
                                {parent && (
                                    <span className="block truncate text-xs text-muted-foreground">
                                        {parent.title}
                                    </span>
                                )}
                            </span>
                        </button>
                    );
                })}
                {!candidates.length && (
                    <p className="p-2 text-sm text-muted-foreground">
                        Nema dostupnih stranica.
                    </p>
                )}
            </div>
            {error && (
                <p role="alert" className="text-sm text-red-600">
                    {error}
                </p>
            )}
        </Modal>
    );
}
