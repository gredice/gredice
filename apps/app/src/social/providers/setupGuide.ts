import type { SocialProvider } from '@gredice/storage';

export const socialProviderSetupGuides = {
    reddit: {
        title: 'Odaberi zajednicu',
        summary: 'Objavljuj tekst i poveznice u odabranim zajednicama.',
        instruction:
            'Na Redditu otvori zajednicu i kopiraj njezinu poveznicu ili naziv s oznakom r/. Provjeri dopuštaju li pravila zajednice objave s ovog računa.',
        destination: 'Zajednica na Redditu',
        example: 'r/gardening',
        allowed: 'Dopuštene zajednice',
        access: 'Odobri aplikaciji objavljivanje (submit) u ime korisnika. Na poslužitelju dopusti odabrane zajednice bez prefiksa r/.',
        docs: 'Reddit API za objave',
        docsUrl: 'https://www.reddit.com/dev/api/#POST_api_submit',
    },
    instagram: {
        title: 'Pronađi profesionalni Instagram račun',
        summary:
            'Objavljuj fotografije, videozapise i priče s poslovnog ili autorskog profila.',
        instruction:
            'U alatu Graph API Explorer odaberi aplikaciju i korisnika koji upravlja povezanom Facebook stranicom. Odobri pristup popisu stranica (pages_show_list) pa pokreni ovaj GET upit.',
        destination: 'ID Instagram računa',
        example: '17841400000000000',
        allowed: 'Dopušteni ID-jevi Instagram računa',
        access: 'Za Facebook Login provjeri dozvole instagram_basic, pages_read_engagement i instagram_content_publish. Slike i videozapisi moraju biti dostupni Meti putem javne poveznice.',
        docs: 'Objavljivanje na Instagramu',
        docsUrl:
            'https://developers.facebook.com/docs/instagram-platform/content-publishing/',
    },
    facebook: {
        title: 'Odaberi Facebook stranicu',
        summary: 'Objavljuj u ime stranice kojom upravljaš.',
        instruction:
            'U alatu Graph API Explorer odaberi korisnika koji upravlja stranicom. Odobri pristup popisu stranica (pages_show_list). Pokreni ovaj GET upit i pronađi stranicu po nazivu.',
        destination: 'ID Facebook stranice',
        example: '1234567890',
        allowed: 'Dopušteni ID-jevi stranica',
        access: 'Za objavu videozapisa i Reelsa odobri pages_show_list, pages_read_engagement i pages_manage_posts. Zatim izradi novi pristupni token odabrane stranice i postavi ga na poslužitelju.',
        docs: 'Objavljivanje na Facebook stranici',
        docsUrl: 'https://developers.facebook.com/docs/pages-api/posts/',
    },
    google_business: {
        title: 'Pronađi lokaciju tvrtke',
        summary:
            'Objavljuj novosti na jednoj lokaciji Google poslovnog profila.',
        instruction:
            'Na Googleovim poveznicama ispod polja otvori „Try it”. Prvo dohvati popis računa, zatim lokacije odabranog računa. Odaberi poslovnicu po nazivu.',
        destination: 'Lokacija poslovnog profila',
        example: 'accounts/123/locations/456',
        allowed: 'Dopuštene lokacije',
        access: 'U Google Cloudu omogući Business Profile API-je. Vlasnik ili upravitelj lokacije treba odobriti pristup poslovnom profilu putem OAuth-a (business.manage).',
        docs: 'Objave na Google poslovnom profilu',
        docsUrl:
            'https://developers.google.com/my-business/reference/rest/v4/accounts.locations.localPosts/create',
    },
    x: {
        title: 'Odredi profil za poveznice na objave',
        summary:
            'Gredice koriste korisničko ime za sastavljanje poveznice na svaku novu objavu.',
        instruction:
            'Na mreži X otvori profil s kojeg želiš objavljivati. Kopiraj adresu profila ili korisničko ime ispod prikazanog imena.',
        destination: 'Korisničko ime na mreži X',
        example: '@gredice',
        allowed: 'Dopušteni profili na mreži X',
        access: 'U razvojnom sučelju mreže X omogući pisanje objava. Autoriziraj upravo ovaj profil jer račun koji objavljuje određuje korisnički token.',
        docs: 'Objave putem X API-ja',
        docsUrl: 'https://docs.x.com/x-api/posts/create-post',
    },
    tiktok: {
        title: 'Pronađi TikTok kanal u Bufferu',
        summary:
            'Zakaži objavu u Gredicama. Buffer će je automatski poslati na TikTok.',
        instruction:
            'U Bufferu otvori Channels i pronađi povezani TikTok profil. Kopiraj korisničko ime s oznakom @ ili poveznicu na profil.',
        destination: 'TikTok profil autora',
        example: '@gredice',
        allowed: 'Dopuštene oznake autora',
        access: 'U postavkama Buffera otvori API. Upotrijebi postojeći ključ ako ima potrebne dozvole. Administrator ga sprema samo na poslužitelju.',
        docs: 'Otvori API postavke Buffera',
        docsUrl: 'https://publish.buffer.com/settings/api',
    },
    threads: {
        title: 'Odaberi autora na Threadsima',
        summary:
            'Odredi koji će se profil koristiti pri izradi i objavi sadržaja.',
        instruction:
            'Za vlastiti profil odaberi račun koji je odobrio pristup aplikaciji. Ako imaš njegov brojčani ID, možeš ga navesti izravno.',
        destination: 'ID Threads profila',
        example: '17841400000000000',
        allowed: 'Dopušteni Threads profili',
        access: 'U aplikaciji na platformi Meta uključi Threads API. Prijavi se odabranim profilom i odobri čitanje profila (threads_basic) i objavljivanje (threads_content_publish).',
        docs: 'Objave na Threadsima',
        docsUrl: 'https://developers.facebook.com/docs/threads/posts',
    },
    linkedin: {
        title: 'Tko objavljuje na LinkedInu?',
        summary: 'Objavljuj kao organizacija ili u svoje ime.',
        instruction:
            'Odaberi vrstu autora. Gredice će od ID-ja sastaviti LinkedIn oznaku autora (URN). Možeš zalijepiti i cijeli URN.',
        destination: 'Autor na LinkedInu',
        example: 'urn:li:organization:123456',
        allowed: 'Dopušteni autori (URN)',
        access: 'Za osobne objave zatraži dozvolu w_member_social. Za tvrtku zatraži w_organization_social i provjeri ima li prijavljeni član pravo objavljivati na stranici.',
        docs: 'Autori i dozvole na LinkedInu',
        docsUrl:
            'https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api',
    },
    whatsapp: {
        title: 'Odredi primatelja poruke',
        summary:
            'WhatsApp šalje izravne poruke. Svaku poruku prima odabrani broj.',
        instruction:
            'Za prvu poruku odaberi vlastiti testni broj. Upiši broj s pozivnim brojem države, bez početne lokalne nule.',
        destination: 'Broj primatelja',
        example: '+385 91 123 4567',
        allowed: 'Dopušteni brojevi primatelja',
        access: 'U postavkama aplikacije na platformi Meta otvori WhatsApp → API Setup. Spremi Phone Number ID pošiljatelja i token s dozvolom whatsapp_business_messaging na poslužitelj.',
        docs: 'Slanje poruka putem WhatsAppa',
        docsUrl:
            'https://developers.facebook.com/docs/whatsapp/cloud-api/guides/send-messages',
    },
} satisfies Record<
    SocialProvider,
    {
        title: string;
        summary: string;
        instruction: string;
        destination: string;
        example: string;
        allowed: string;
        access: string;
        docs: string;
        docsUrl: string;
    }
>;

export function accountSetupGuide(
    provider: SocialProvider,
    viaBuffer: boolean,
) {
    const guide = socialProviderSetupGuides[provider];
    if (!viaBuffer || (provider !== 'instagram' && provider !== 'facebook'))
        return guide;
    const instagram = provider === 'instagram';
    return {
        ...guide,
        title: instagram
            ? 'Poveži Instagram putem Buffera'
            : 'Poveži Facebook stranicu putem Buffera',
        instruction: instagram
            ? 'U Bufferu uz profesionalni Instagram račun otvori Settings. Kopiraj adresu iz preglednika. Osobni profili podržavaju samo podsjetnike.'
            : 'U Bufferu pronađi Facebook stranicu, otvori Settings i kopiraj adresu iz preglednika. Grupe ne podržavaju automatsko slanje.',
        destination: 'Poveznica na kanal u Bufferu',
        example: 'https://publish.buffer.com/channels/…/settings',
        allowed: 'Dopušteni kanali u Bufferu',
        access: instagram
            ? 'Objave zakazuješ u Gredicama. Buffer šalje pojedinačni video kao Reel. Za priču odaberi jednu fotografiju ili video.'
            : 'Objave zakazuješ u Gredicama. Za karticu poveznice odaberi objavu s poveznicom bez dodatnih medija.',
        docs: 'Otvori API postavke Buffera',
        docsUrl: 'https://publish.buffer.com/settings/api',
    };
}
