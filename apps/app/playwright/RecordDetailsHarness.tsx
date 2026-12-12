import {
    EntityDetailsPropertiesLayout,
    EntityDetailsPropertiesPanel,
    EntityDetailsPropertiesProvider,
    EntityDetailsPropertiesToggle,
} from '../components/admin/details';

export function RecordDetailsHarness() {
    return (
        <EntityDetailsPropertiesProvider>
            <EntityDetailsPropertiesToggle />
            <EntityDetailsPropertiesLayout
                properties={
                    <EntityDetailsPropertiesPanel>
                        <button type="button">Uredi ulogu</button>
                        <div className="h-[1100px]">Svojstva</div>
                    </EntityDetailsPropertiesPanel>
                }
            >
                <a href="#account">Otvori račun</a>
                <div className="h-[1100px]">Povijest prijava</div>
            </EntityDetailsPropertiesLayout>
        </EntityDetailsPropertiesProvider>
    );
}
