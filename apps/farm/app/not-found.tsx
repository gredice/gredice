import { FarmPage } from '../components/FarmPage';
import { FarmPageHeader } from '../components/FarmPageHeader';
import { HomeButton } from '../components/HomeButton';

export default function FarmNotFound() {
    return (
        <FarmPage className="pt-4">
            <FarmPageHeader
                title="Stranica nije pronađena"
                back={<HomeButton className="-ml-2" title="Natrag na Danas" />}
            />
            <p className="farm-empty">
                Provjeri poveznicu ili se vrati na današnje zadatke.
            </p>
        </FarmPage>
    );
}
