import { GameDeliveryIcon } from '@gredice/ui/GameIcons';
import { Stack } from '@gredice/ui/Stack';
import { DeliveryAddressesSection } from '../../shared-ui/delivery/DeliveryAddressesSection';
import { DeliveryRequestsSection } from '../../shared-ui/delivery/DeliveryRequestsSection';
import { GameSectionHeader } from '../../shared-ui/game-pieces/GameSectionHeader';

export function DeliveryTab() {
    return (
        <Stack spacing={6}>
            <GameSectionHeader icon={<GameDeliveryIcon aria-hidden />}>
                Dostava
            </GameSectionHeader>
            <Stack
                spacing={4}
                className="overflow-y-auto max-h-[calc(100dvh-200px)]"
            >
                <Stack spacing={4}>
                    <DeliveryAddressesSection />
                </Stack>
                <Stack spacing={4}>
                    <DeliveryRequestsSection />
                </Stack>
            </Stack>
        </Stack>
    );
}
