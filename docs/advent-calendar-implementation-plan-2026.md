# Plan izvedbe adventskog kalendara

Epic: [#5222](https://github.com/gredice/gredice/issues/5222) · Uredan `2828593d-1403-45a6-b9bb-0ce555906f2b`

Plan prati [prijedloge i odabrani V6](./advent-calendar-improvements-2026.md). Demo se pregledava kroz PR; produkcijska implementacija ostaje otvorena u podzadacima.

| Prijedlog | Podzadatak | Prioritet | Preduvjeti |
| --- | --- | --- | --- |
| 1 | [#5223 — [Advent] Support annual campaigns and preserve historical calendars](https://github.com/gredice/gredice/issues/5223) | P0 | — |
| 2 | [#5224 — [Advent] Make today and daily availability clear in the calendar](https://github.com/gredice/gredice/issues/5224) | P1 | #5223, #5231, #5233 |
| 3 | [#5225 — [Advent] Shorten onboarding and keep campaign rules available](https://github.com/gredice/gredice/issues/5225) | P1 | #5223 |
| 4 | [#5226 — [Advent] Explain final reward eligibility from campaign rules](https://github.com/gredice/gredice/issues/5226) | P1 | #5223 |
| 5 | [#5227 — [Advent] Define and implement one missed-day recovery for a future campaign](https://github.com/gredice/gredice/issues/5227) | P2 — campaign-rule decision required | #5223, #5226, #5231 |
| 6 | [#5228 — [Advent] Add opt-in reminders with time and channel preferences](https://github.com/gredice/gredice/issues/5228) | P2 | #5223, #5224 |
| 7 | [#5229 — [Advent] Show where rewards were added and useful next actions](https://github.com/gredice/gredice/issues/5229) | P1 | #5223, #5231 |
| 8 | [#5230 — [Advent] Connect gift history with existing PineAdvent decoration progress](https://github.com/gredice/gredice/issues/5230) | P2 | #5223, #5229 |
| 9 | [#5231 — [Advent] Make reward opening idempotent and recover from uncertain responses](https://github.com/gredice/gredice/issues/5231) | P0 | #5223 |
| 10 | [#5232 — [Advent] Verify responsive layout, keyboard access and reduced motion](https://github.com/gredice/gredice/issues/5232) | P1 | #5233, #5224, #5225, #5229 |
| Redizajn | [#5233 — [Advent] Implement Zimski vrt calendar redesign from the reviewed V6 demo](https://github.com/gredice/gredice/issues/5233) | P1 | #5234 |
| Testiranje datuma | [#5234 — [Advent] Add feature flags and Debug HUD date simulation for redesign testing](https://github.com/gredice/gredice/issues/5234) | P1 — testing foundation | — |

## Feature flagovi i Debug HUD

`enableAdventCalendarRedesign` odvaja novi izgled od postojećeg kalendara. `enableAdventCalendarDateSimulation`, zajedno s postojećim `enableDebugHud`, omogućuje izbor Advent datuma i povratak na stvarno vrijeme. Oba nova flaga početno su isključena.

U Vercel Toolbaru razvojnog ili pretpreglednog okruženja uključi `enableDebugHud` i `enableAdventCalendarDateSimulation`. U Debug HUD-u otvori **Time**, zatim **Simulacija Adventa**. Upiši datum i vrijeme u zoni `Europe/Zagreb` ili odaberi razdoblje prije Adventa, 1., 12. ili 24. prosinca ili vrijeme nakon Adventa. **Dan** i **Noć** mijenjaju sat na odabranom datumu. Otvori **Adventski kalendar · simulacija** u HUD-u. Kalendar prati isti sat kao sezona i svjetlo vrta.

Izbornik **Ogledno stanje kalendara** prikazuje učitavanje, grešku učitavanja ili grešku pri otvaranju polja. Ponovni pokušaj učitava ogledni kalendar ili otvara ogledno polje. Simulacija čuva otvaranja u memoriji i koristi ogledne nagrade i podatke. **Vrati stvarno vrijeme**, **Reset time** ili isključivanje zastavice briše ogledni napredak i vraća stvarno stanje. Poslužitelj odlučuje o stvarnoj dostupnosti i dodjeli.

## Redoslijed

P0 temelji kampanje i pouzdanog otvaranja prethode aktivaciji stvarnih nagrada. Izolirana simulacija prethodi provjeri redizajna. Dnevni tok, uvod i prikaz nagrade koriste te temelje; provjera pristupačnosti obuhvaća završni integrirani kalendar. P2 podsjetnici, zbirka i nadoknada propuštenog dana imaju vlastite preduvjete.

Za 2026. svako se polje može otvoriti i sljedeći dan. Ovaj plan ne mijenja povijesne uvjete za 2025. Objavljivanje demo PR-a ne zatvara implementacijske podzadatke.

## Konfiguracija kampanje 2026.

API otvara kampanju `calendar-2026` samo ako su istodobno postavljeni
`GREDICE_ADVENT_2026_ENABLED=true` i valjan privatni `GREDICE_ADVENT_2026_CONFIG`.
Bez njih javno otkrivanje kampanje vraća `campaign: null`, a izravni zahtjevi
za stanje i otvaranje dobivaju 404. Povijest `calendar-2025` ostaje dostupna
na postojećoj autentificiranoj ruti, a staro otvaranje ostaje zatvoreno.

JSON konfiguracija sadrži `rulesUrl` i `rewardsByDay` s 24 popisa. Svaki
popis sadrži najmanje dvije različite digitalne varijante približno jednake
vrijednosti. Indeks 0 pripada 1. prosinca. Svako valjano otvaranje slučajno
odabire i sprema jednu varijantu. Ponovljeni zahtjev vraća istu dodjelu.
`outletCouponDays` navodi dane kada svako valjano otvaranje uz digitalni
poklon donosi i kupon. [Referentni raspored](../apps/api/lib/occasions/advent2026.rewardSchedule.json)
predlaže 40 ili 41 suncokret na redovne dane, 199 ili 200 suncokreta 6.,
12. i 18. prosinca te 999 ili 1.000 suncokreta 24. prosinca. Poklon kutije
su 4., 9., 11., 15., 17. i 21. prosinca, a kuponi 1., 6., 13. i 20. prosinca.
Najviše 2.174 suncokreta može se dobiti izravno iz svih 24 polja.
Potvrdi popis i budžet prije uporabe u produkciji.

Prvo polje dodaje adventski bor u ruksak ako ga račun još nema u ruksaku,
vrtu ili vrtnoj kutiji. Dobivene blokove možeš postaviti iz ruksaka.
Poklon kutije iz 2026. mogu se otvoriti od 25. prosinca u 00:00 u Hrvatskoj
za nasumičnu sortu biljke ili vrtnu radnju. Postojeće kutije zadržavaju svoj
rok otvaranja.

Nova vratašca postaju dostupna svakog dana od 1. do 24. prosinca prema
vremenu u Hrvatskoj (`Europe/Zagreb`). Svaka se vratašca mogu otvoriti jednom
po računu, do kraja sljedećeg dana. Tako se na isti datum mogu otvoriti i
jučerašnja i današnja vratašca, redoslijedom po izboru. Otvaranje u produljenom
roku donosi iste nagrade i računa se među 24 otvaranja za fizički poklon.
Vratašca za 24. prosinca dostupna su do kraja 25. prosinca. Dnevni podsjetnici
odnose se na nova vratašca od 1. do 24. prosinca. Nagrade pripadaju
registriranom računu i ne traže vrt. Kupon automatski umanjuje cijenu jedne
novorezervirane Outlet presadnice za 25 % bez minimalnog iznosa za Outlet.
Vrijedi do kraja 1. lipnja 2027. prema vremenu u Hrvatskoj. Kupon se vraća
među dostupne nakon oslobađanja rezervacije ako još vrijedi. Obična rezervacija
s kuponom istječe najkasnije u trenutku isteka kupona. Kartično plaćanje
započeto dok kupon vrijedi zadržava rezerviranu cijenu do završetka ili isteka
Stripe sesije. Otkazivanje sesije oslobađa rezervaciju. Nakon pretvaranja
rezervacije u kupnju kupon ostaje iskorišten.
Outlet košarice nemaju Gredice prag od 1 €. Za kartičnu naplatu u eurima
Stripe primjenjuje donju granicu od 0,50 €. Košarica za manji iznos upućuje
korisnika na plaćanje suncokretima.
Rezervacija po redovnoj cijeni zadržava svoju cijenu. Za primjenu novog kupona
ukloni presadnicu i ponovno je dodaj. Redoviti Outlet posao svake pune ure
oslobađa istekle rezervacije bez aktivnog kartičnog pokušaja. Zaseban Stripe
posao svakih pet minuta usklađuje prekinute i napuštene pokušaje. Dok se pokušaj
još može naplatiti, rezervacija ostaje zaštićena i kupon se ne može ponovno primijeniti.

### Objava i aktivacija

1. Provjeri katalog i proračun promocije. Potvrdi zalihu završnog poklona,
   postupak preuzimanja i čuvanje podataka iz ankete.
2. U administraciji pod **Sadržaj → Natječaji** objavi zapis **Adventski
   kalendar 2026** i provjeri da se
   [pravila](https://www.gredice.com/legalno/natjecaji/adventski-kalendar-2026) i
   [obavijest o privatnosti](https://www.gredice.com/legalno/natjecaji/adventski-kalendar-2026#privatnost)
   otvaraju iz vrta. Pravila vrijede za konkretan katalog i način dodjele.
3. Na API postavi pregledani JSON u `GREDICE_ADVENT_2026_CONFIG`, provjeri
   integraciju u prijavljenom vrtu na testnom računu i aktiviraj
   `GREDICE_ADVENT_2026_ENABLED=true` prije kraja 1. prosinca u Hrvatskoj.
   Ako prvi dan istekne prije aktivacije, treba uskladiti raspored i pravila
   da svaki sudionik može ostvariti svih 24 otvaranja.
4. Nakon 25. prosinca ostavi konfiguraciju dostupnom za prikaz evidentiranih
   otvaranja i kupona. Poslužitelj automatski zatvara nova otvaranja.

### Ažuriranje aktivne kampanje

API u važećem produkcijskom katalogu koristi popise poklon kutija za 11. i
17. prosinca iz [referentnog rasporeda](../apps/api/lib/occasions/advent2026.rewardSchedule.json).
Svi ostali dani i kuponi čitaju se iz postojeće konfiguracije. Pohranjene
dodjele ostaju dostupne prema postojećim potvrdama otvaranja.

S objavom API-ja i vrta uskladi zapis **Adventski kalendar 2026** u **Sadržaj →
Natječaji**. Datum završetka postavi na 25. prosinca 2026. u 23:59 po
hrvatskom vremenu. U odjeljku **Trajanje i sudjelovanje** zamijeni odlomke o
trajanju i roku otvaranja sljedećim tekstom:

> Nova polja dostupna su u [aplikaciji Gredice](https://vrt.gredice.com/pregled-vrta?advent=open) od
> 1. do 24. prosinca 2026. Sudjelovanje je besplatno uz aktivan korisnički račun.
> Za otvaranje polja ne trebaš ništa kupiti.
>
> Svako polje možeš otvoriti jednom po računu, na dan kojem pripada ili do
> kraja sljedećeg dana prema hrvatskom vremenu. Zadnje polje, za 24. prosinca,
> možeš otvoriti do kraja 25. prosinca. Svako otvaranje u tom roku donosi
> dnevni poklon i računa se za fizički poklon. Ako račun koristi više članova,
> dijele napredak i za to se polje računa jedno otvaranje.

U odjeljku **Dnevni pokloni** navedi da šest polja donosi po jednu poklon
kutiju. U rečenici o boru napiši „polje za 1. prosinca” kako bi bilo jasno
da bor pripada i računu koji to polje valjano otvori sljedeći dan.

### Završni poklon

U administraciji pod **Prigode** otvori anketu za preuzimanje. Objavi
pregledanu anketu. Od 26. prosinca u 00:00 prema vremenu u Hrvatskoj provjeri
popis primatelja i pošalji je računima koji još čekaju poklon. Upute trebaju
sadržavati otkrivanje poklona, mjesto osobnog preuzimanja i način prethodne
najave. Gredice snose dostavu unutar Hrvatske. Za sudionike izvan Hrvatske osobno preuzimanje je
dostupno 90 dana od primitka uputa. Evidentiraj uručenje po računu u **Prigodama**.

Zapisi o napretku, dodjelama, rezervaciji kupona i fizičkom poklonu koriste
postojeću tablicu događaja. Dodatna migracija nije potrebna.

### Pretpregled cijelog Adventa

Na Garden projektu `GREDICE_ADVENT_EPIC_PREVIEW=true` u Vercel Preview
okruženju uključuje `enableAdventEpicTesting`. Ta zastavica zajedno uključuje
Debug HUD, izoliranu simulaciju i Zimski vrt. Postavi je samo na grani za
pretpregled. Produkcijski API ima zasebnu zastavicu, a objavom pravila upravlja
se kroz zapis u **Natječajima**. Za provjeru poveznice u Garden Preview
okruženju upiši adresu pravila u `GREDICE_ADVENT_EPIC_PREVIEW_RULES_URL`.

Otvori `/debug/sandbox?date=2026-12-12` na Garden Preview instalaciji
i odaberi **Adventski kalendar · simulacija**. Za promjenu datuma, doba
dana ili simuliranog odgovora otvori **Debug → Time → Simulacija Adventa**.

U simulaciji su pokloni i postavke podsjetnika ogledni i ostaju u memoriji.
U stvarnoj kampanji propušteno polje istječe prema pravilima za 2026. Pregled
propuštenog polja vodi natrag do današnjeg polja. Nadoknada za buduće kampanje
traži zasebna pravila, posebno za uvjet svih 24 otvaranja.

Podsjetnik je dobrovoljan i sprema se po računu. Sudionik bira lokalno
vrijeme, vremensku zonu i obavijest u vrtu ili pregledniku. Ako je odabrano
vrijeme danas već prošlo, podsjetnik počinje sutra. Slanje traži aktivnu
kampanju i danas dostupno, još neotvoreno polje.
