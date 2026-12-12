import {
    type ComponentProps,
    type ReactElement,
    useState,
    useSyncExternalStore,
} from 'react';
import { Modal } from '../Modal';
import { Popper } from '../Popper';
import { FilterPanel } from './FilterPanel';

const phone = '(max-width: 767px)';
function subscribe(refresh: () => void) {
    const media = window.matchMedia(phone);
    media.addEventListener('change', refresh);
    return () => media.removeEventListener('change', refresh);
}

export function FilterTrigger({
    trigger,
    apply,
    ...props
}: Omit<ComponentProps<typeof FilterPanel>, 'cancel'> & {
    trigger: ReactElement;
}) {
    const [open, setOpen] = useState(false);
    const mobile = useSyncExternalStore(
        subscribe,
        () => window.matchMedia(phone).matches,
        () => false,
    );
    const panel = open && (
        <FilterPanel
            {...props}
            apply={(changes) => {
                apply(changes);
                setOpen(false);
            }}
            cancel={() => setOpen(false)}
        />
    );
    return mobile ? (
        <Modal
            title="Filtri"
            trigger={trigger}
            open={open}
            onOpenChange={setOpen}
            mobileOverride
        >
            {panel}
        </Modal>
    ) : (
        <Popper
            trigger={trigger}
            open={open}
            onOpenChange={setOpen}
            align="start"
            side="bottom"
            collisionPadding={12}
            className="w-96 max-w-[calc(100vw-1.5rem)] p-3"
            aria-label="Filtri"
        >
            {panel}
        </Popper>
    );
}
