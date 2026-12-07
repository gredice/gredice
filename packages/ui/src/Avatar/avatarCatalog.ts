/// <reference types="next/image-types/global" />

import baldGardenerArtwork from './assets/bald-gardener.webp';
import beardedFarmerArtwork from './assets/bearded-farmer.webp';
import beekeeperArtwork from './assets/beekeeper.webp';
import botanistArtwork from './assets/botanist.webp';
import braidedGardenerArtwork from './assets/braided-gardener.webp';
import bumblebeeArtwork from './assets/bumblebee.webp';
import butterflyArtwork from './assets/butterfly.webp';
import femaleArtwork from './assets/farmer-female.webp';
import maleArtwork from './assets/farmer-male.webp';
import flowerGardenerArtwork from './assets/flower-gardener.webp';
import foxGardenerArtwork from './assets/fox-gardener.webp';
import gardenCatArtwork from './assets/garden-cat.webp';
import gardenChefArtwork from './assets/garden-chef.webp';
import gardenFrogArtwork from './assets/garden-frog.webp';
import gardenGnomeArtwork from './assets/garden-gnome.webp';
import gardenRobotArtwork from './assets/garden-robot.webp';
import grandmaGardenerArtwork from './assets/grandma-gardener.webp';
import grandpaGardenerArtwork from './assets/grandpa-gardener.webp';
import hedgehogArtwork from './assets/hedgehog.webp';
import ladybugArtwork from './assets/ladybug.webp';
import mushroomSpriteArtwork from './assets/mushroom-sprite.webp';
import orchardKeeperArtwork from './assets/orchard-keeper.webp';
import rabbitArtwork from './assets/rabbit.webp';
import rainGardenerArtwork from './assets/rain-gardener.webp';
import teenGardenerArtwork from './assets/teen-gardener.webp';
import baldGardenerThumbnail from './assets/thumbnails/bald-gardener.webp';
import beardedFarmerThumbnail from './assets/thumbnails/bearded-farmer.webp';
import beekeeperThumbnail from './assets/thumbnails/beekeeper.webp';
import botanistThumbnail from './assets/thumbnails/botanist.webp';
import braidedGardenerThumbnail from './assets/thumbnails/braided-gardener.webp';
import bumblebeeThumbnail from './assets/thumbnails/bumblebee.webp';
import butterflyThumbnail from './assets/thumbnails/butterfly.webp';
import femaleThumbnail from './assets/thumbnails/farmer-female.webp';
import maleThumbnail from './assets/thumbnails/farmer-male.webp';
import flowerGardenerThumbnail from './assets/thumbnails/flower-gardener.webp';
import foxGardenerThumbnail from './assets/thumbnails/fox-gardener.webp';
import gardenCatThumbnail from './assets/thumbnails/garden-cat.webp';
import gardenChefThumbnail from './assets/thumbnails/garden-chef.webp';
import gardenFrogThumbnail from './assets/thumbnails/garden-frog.webp';
import gardenGnomeThumbnail from './assets/thumbnails/garden-gnome.webp';
import gardenRobotThumbnail from './assets/thumbnails/garden-robot.webp';
import grandmaGardenerThumbnail from './assets/thumbnails/grandma-gardener.webp';
import grandpaGardenerThumbnail from './assets/thumbnails/grandpa-gardener.webp';
import hedgehogThumbnail from './assets/thumbnails/hedgehog.webp';
import ladybugThumbnail from './assets/thumbnails/ladybug.webp';
import mushroomSpriteThumbnail from './assets/thumbnails/mushroom-sprite.webp';
import orchardKeeperThumbnail from './assets/thumbnails/orchard-keeper.webp';
import rabbitThumbnail from './assets/thumbnails/rabbit.webp';
import rainGardenerThumbnail from './assets/thumbnails/rain-gardener.webp';
import teenGardenerThumbnail from './assets/thumbnails/teen-gardener.webp';
import winterGardenerThumbnail from './assets/thumbnails/winter-gardener.webp';
import woodenRobotThumbnail from './assets/thumbnails/wooden-robot.webp';
import youngFarmerBoyThumbnail from './assets/thumbnails/young-farmer-boy.webp';
import youngFarmerGirlThumbnail from './assets/thumbnails/young-farmer-girl.webp';
import winterGardenerArtwork from './assets/winter-gardener.webp';
import woodenRobotArtwork from './assets/wooden-robot.webp';
import youngFarmerBoyArtwork from './assets/young-farmer-boy.webp';
import youngFarmerGirlArtwork from './assets/young-farmer-girl.webp';

// Stable profile values: never persist build-specific imported asset URLs.
export const farmerAvatarUrls = {
    male: 'https://cdn.gredice.com/avatars/farmer-male.png',
    female: 'https://cdn.gredice.com/avatars/farmer-female.png',
};

export const avatarCategories = ['Vrtlari', 'Životinje', 'Maštoviti likovi'];

export const builtInAvatars = [
    {
        id: 'farmer-male',
        label: 'Farmer',
        category: 'Vrtlari',
        avatarUrl: farmerAvatarUrls.male,
        artwork: maleArtwork,
        thumbnail: maleThumbnail,
    },
    {
        id: 'farmer-female',
        label: 'Farmerka',
        category: 'Vrtlari',
        avatarUrl: farmerAvatarUrls.female,
        artwork: femaleArtwork,
        thumbnail: femaleThumbnail,
    },
    {
        id: 'bearded-farmer',
        label: 'Bradati farmer',
        category: 'Vrtlari',
        avatarUrl: 'https://cdn.gredice.com/avatars/bearded-farmer.webp',
        artwork: beardedFarmerArtwork,
        thumbnail: beardedFarmerThumbnail,
    },
    {
        id: 'grandpa-gardener',
        label: 'Djed vrtlar',
        category: 'Vrtlari',
        avatarUrl: 'https://cdn.gredice.com/avatars/grandpa-gardener.webp',
        artwork: grandpaGardenerArtwork,
        thumbnail: grandpaGardenerThumbnail,
    },
    {
        id: 'grandma-gardener',
        label: 'Baka vrtlarica',
        category: 'Vrtlari',
        avatarUrl: 'https://cdn.gredice.com/avatars/grandma-gardener.webp',
        artwork: grandmaGardenerArtwork,
        thumbnail: grandmaGardenerThumbnail,
    },
    {
        id: 'flower-gardener',
        label: 'Cvjetna vrtlarica',
        category: 'Vrtlari',
        avatarUrl: 'https://cdn.gredice.com/avatars/flower-gardener.webp',
        artwork: flowerGardenerArtwork,
        thumbnail: flowerGardenerThumbnail,
    },
    {
        id: 'orchard-keeper',
        label: 'Čuvarica voćnjaka',
        category: 'Vrtlari',
        avatarUrl: 'https://cdn.gredice.com/avatars/orchard-keeper.webp',
        artwork: orchardKeeperArtwork,
        thumbnail: orchardKeeperThumbnail,
    },
    {
        id: 'young-farmer-boy',
        label: 'Mali farmer',
        category: 'Vrtlari',
        avatarUrl: 'https://cdn.gredice.com/avatars/young-farmer-boy.webp',
        artwork: youngFarmerBoyArtwork,
        thumbnail: youngFarmerBoyThumbnail,
    },
    {
        id: 'young-farmer-girl',
        label: 'Mala farmerka',
        category: 'Vrtlari',
        avatarUrl: 'https://cdn.gredice.com/avatars/young-farmer-girl.webp',
        artwork: youngFarmerGirlArtwork,
        thumbnail: youngFarmerGirlThumbnail,
    },
    {
        id: 'teen-gardener',
        label: 'Mladi vrtlar',
        category: 'Vrtlari',
        avatarUrl: 'https://cdn.gredice.com/avatars/teen-gardener.webp',
        artwork: teenGardenerArtwork,
        thumbnail: teenGardenerThumbnail,
    },
    {
        id: 'braided-gardener',
        label: 'Vrtlarica s pletenicama',
        category: 'Vrtlari',
        avatarUrl: 'https://cdn.gredice.com/avatars/braided-gardener.webp',
        artwork: braidedGardenerArtwork,
        thumbnail: braidedGardenerThumbnail,
    },
    {
        id: 'bald-gardener',
        label: 'Vrtlar s naočalama',
        category: 'Vrtlari',
        avatarUrl: 'https://cdn.gredice.com/avatars/bald-gardener.webp',
        artwork: baldGardenerArtwork,
        thumbnail: baldGardenerThumbnail,
    },
    {
        id: 'rain-gardener',
        label: 'Vrtlarica na kiši',
        category: 'Vrtlari',
        avatarUrl: 'https://cdn.gredice.com/avatars/rain-gardener.webp',
        artwork: rainGardenerArtwork,
        thumbnail: rainGardenerThumbnail,
    },
    {
        id: 'winter-gardener',
        label: 'Zimski vrtlar',
        category: 'Vrtlari',
        avatarUrl: 'https://cdn.gredice.com/avatars/winter-gardener.webp',
        artwork: winterGardenerArtwork,
        thumbnail: winterGardenerThumbnail,
    },
    {
        id: 'beekeeper',
        label: 'Pčelarica',
        category: 'Vrtlari',
        avatarUrl: 'https://cdn.gredice.com/avatars/beekeeper.webp',
        artwork: beekeeperArtwork,
        thumbnail: beekeeperThumbnail,
    },
    {
        id: 'botanist',
        label: 'Botaničarka',
        category: 'Vrtlari',
        avatarUrl: 'https://cdn.gredice.com/avatars/botanist.webp',
        artwork: botanistArtwork,
        thumbnail: botanistThumbnail,
    },
    {
        id: 'garden-chef',
        label: 'Vrtni kuhar',
        category: 'Vrtlari',
        avatarUrl: 'https://cdn.gredice.com/avatars/garden-chef.webp',
        artwork: gardenChefArtwork,
        thumbnail: gardenChefThumbnail,
    },
    {
        id: 'garden-robot',
        label: 'Vrtni robot',
        category: 'Maštoviti likovi',
        avatarUrl: 'https://cdn.gredice.com/avatars/garden-robot.webp',
        artwork: gardenRobotArtwork,
        thumbnail: gardenRobotThumbnail,
    },
    {
        id: 'wooden-robot',
        label: 'Drveni robot',
        category: 'Maštoviti likovi',
        avatarUrl: 'https://cdn.gredice.com/avatars/wooden-robot.webp',
        artwork: woodenRobotArtwork,
        thumbnail: woodenRobotThumbnail,
    },
    {
        id: 'butterfly',
        label: 'Leptir',
        category: 'Životinje',
        avatarUrl: 'https://cdn.gredice.com/avatars/butterfly.webp',
        artwork: butterflyArtwork,
        thumbnail: butterflyThumbnail,
    },
    {
        id: 'bumblebee',
        label: 'Bumbar',
        category: 'Životinje',
        avatarUrl: 'https://cdn.gredice.com/avatars/bumblebee.webp',
        artwork: bumblebeeArtwork,
        thumbnail: bumblebeeThumbnail,
    },
    {
        id: 'ladybug',
        label: 'Bubamara',
        category: 'Životinje',
        avatarUrl: 'https://cdn.gredice.com/avatars/ladybug.webp',
        artwork: ladybugArtwork,
        thumbnail: ladybugThumbnail,
    },
    {
        id: 'garden-frog',
        label: 'Vrtna žabica',
        category: 'Životinje',
        avatarUrl: 'https://cdn.gredice.com/avatars/garden-frog.webp',
        artwork: gardenFrogArtwork,
        thumbnail: gardenFrogThumbnail,
    },
    {
        id: 'hedgehog',
        label: 'Ježić',
        category: 'Životinje',
        avatarUrl: 'https://cdn.gredice.com/avatars/hedgehog.webp',
        artwork: hedgehogArtwork,
        thumbnail: hedgehogThumbnail,
    },
    {
        id: 'rabbit',
        label: 'Zeko',
        category: 'Životinje',
        avatarUrl: 'https://cdn.gredice.com/avatars/rabbit.webp',
        artwork: rabbitArtwork,
        thumbnail: rabbitThumbnail,
    },
    {
        id: 'garden-cat',
        label: 'Vrtna maca',
        category: 'Životinje',
        avatarUrl: 'https://cdn.gredice.com/avatars/garden-cat.webp',
        artwork: gardenCatArtwork,
        thumbnail: gardenCatThumbnail,
    },
    {
        id: 'fox-gardener',
        label: 'Lisica vrtlarica',
        category: 'Životinje',
        avatarUrl: 'https://cdn.gredice.com/avatars/fox-gardener.webp',
        artwork: foxGardenerArtwork,
        thumbnail: foxGardenerThumbnail,
    },
    {
        id: 'mushroom-sprite',
        label: 'Duh gljive',
        category: 'Maštoviti likovi',
        avatarUrl: 'https://cdn.gredice.com/avatars/mushroom-sprite.webp',
        artwork: mushroomSpriteArtwork,
        thumbnail: mushroomSpriteThumbnail,
    },
    {
        id: 'garden-gnome',
        label: 'Vrtni patuljak',
        category: 'Maštoviti likovi',
        avatarUrl: 'https://cdn.gredice.com/avatars/garden-gnome.webp',
        artwork: gardenGnomeArtwork,
        thumbnail: gardenGnomeThumbnail,
    },
];
