import { FarmSearch } from '../../components/FarmSearch';

export function BedSearch({
    value,
    onChange,
}: {
    value: string;
    onChange: (value: string) => void;
}) {
    return (
        <FarmSearch
            label="Broj gredice, biljka ili sorta"
            maxLength={100}
            value={value}
            onChange={onChange}
        />
    );
}
