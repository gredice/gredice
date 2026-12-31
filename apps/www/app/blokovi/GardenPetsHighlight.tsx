import { Typography } from '@gredice/ui/Typography';
import { Card, CardContent } from '../../components/shared/Card';
import type { GardenPet } from '../../lib/pets/gardenPets';

import { GardenPetLink } from './GardenPetLink';

export function GardenPetsHighlight({ pets }: { pets: readonly GardenPet[] }) {
    return (
        <Card className="border-tertiary border-b-4">
            <CardContent noHeader>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-6">
                    <div className="lg:w-48 lg:shrink-0">
                        <Typography component="h2" level="h5">
                            Ljubimci
                        </Typography>
                        <Typography level="body2" secondary>
                            Postavi njihov blok i dosele se u vrt.
                        </Typography>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {pets.map((pet) => (
                            <GardenPetLink key={pet.slug} pet={pet} />
                        ))}
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}
