# Sven: drift, personvern og gjenoppretting

Gjelder lanseringsarbeidet i PR #90, 1. desember 2026. PR-en skal fortsatt være utkast og skal ikke merges eller produksjonsaktiveres før hele lanseringen er klar. En separat GitHub-basert Preview, Development-nøkkel eller bestemt databaseleverandør for tester er ikke egne produktkrav. Det nødvendige er en avgrenset, etterprøvbar test av den faktiske leveransen med ekte tjenester før lansering.

## Implementert

- «Drift» i administrasjonen viser nødstopp, kostnader/reservasjoner, køpuls, fastlåste jobber og kontrollert backup. Bare administrator kan hente denne informasjonen. Stopp/gjenåpning og manuell backup krever gjeldende administratorpassord og revisjonsføres uten passord.
- Driftsstopp lagres i databasen og kontrolleres før reservasjon og like før et modellkall startes. Arbeid som allerede er sendt kan fullføres. Stopp sletter ikke arbeid. Gjenåpning nullstiller verken et separat globalt kostnadsstopp eller ukjent forbruk.
- Jobb-ID i Sven-loggen kan slås opp i administrasjonen. Oppslaget leser status, fase og avregning, uten spørsmål, svar, filnavn, tittel eller e-post. Loggfelter er begrenset av en tillatt liste; rå leverandørfeil logges ikke.
- `GET /api/sven/health` og Sven-komponenten i eksisterende `/api/health` kontrollerer kundetjenesten. Sistnevnte beholder den eksisterende Checkly-varslingen. GitHub-tilgjengelighet brukes ikke lenger som bevis for kundechat.
- En kryptert, ikke fakturerbar kontrollmelding går gjennom samme Vercel-kø og konsument som analysene. Den sendes høyst hvert femte minutt når helseruten kontrolleres. Bare siste nonce kan kvitteres; gjentatt/gammel levering fornyer ikke mottakstiden. Ingen modell kalles av køkontrollen.
- Helsekontrollen reagerer på manglende modell-/kontooppsett, manglende køpuls, jobber uten fremdrift i ti minutter, modellfeil, ukjent forbruk, operatørstopp og kostnadsgrense. Produksjon krever også daglig vedlikehold og kontrollert backup, med 26 timers toleranse. Kontrollen gjør ingen fakturerbar modellprøve: leverandørens faktiske svar må fortsatt prøves i brukerreisen.

## Privat, automatisk utløpende backup

Det private Vercel Blob-lageret `fellestall-sven-backup` er opprettet i Frankfurt, koblet til `fellestall`. Bare `FELLESTALL_SVEN_BACKUP_BLOB_TOKEN`, Sensitive og Production, er satt i prosjektet. Verdien er ikke i repoet. Ingen Preview/Development-nøkkel for dette lageret er lagt igjen.

Den samlede pakken inneholder `customer-sven-operations` og en daglig Vercel Cron kl. **02:22 UTC** mot `/api/sven/maintenance`. Cron krever Production og korrekt `CRON_SECRET`. Den eldre administrasjonsjobben beholdes. Denne leveransen bruker daglig cron, og krever ikke en betalt plan bare for hyppigere cron. Den eksisterende eksterne helsekontrollen må være aktiv og hyppig nok til at køpulsen ikke blir eldre enn tolv minutter.

Backup kjører med en databaselease. Et nytt døgns forsøk kan bare registreres som vellykket etter privat tilbakelesing, SHA-256-kontroll og dekryptering/skjemakontroll. Feil merkes i driftskontrollen. Overstørrelse avvises før hele datasettet lastes i minnet. Maksimum er 150 MB JSON før komprimering; større arbeidssett krever dimensjonert databasebackup.

Kopien inneholder kundens dokumenter, filer og jobber, samt et separat kryptert gjenopprettingsgrunnlag for kontoer, passordhasher, tilgang, kreditter, kvoter og avregning. Aktive innloggingsøkter og engangslenker tas ikke med. Administratorens redaksjonelle innhold inngår ikke; det bruker eksisterende backup og Git-historikk.

Lageret sletter objektene automatisk innen 30 dager. Blob runder utløp til UTC-døgn; implementeringen ber derfor om 29 TTL-dager og kontrollerer den faktiske utløpstiden. Biblioteket avviser også arkiv eldre enn 30 dager. En separat slettelogg håndhever sletting og tilbaketrekking av politisk profilsamtykke ved gjenoppretting.

**Faktisk tjenesteprøve 1. desember:** Syntetisk kryptert kopi ble lastet opp til det private lageret, lest tilbake, kontrollert og gjenopprettet i en annen database. Anonym tilgang ga 403. Leverandøren bekreftet automatisk utløp 31. desember. En fil slettet etter kopiering ble utelatt ved bruk av en fersk slettelogg. Testobjektene ble slettet etterpå. Ingen produksjonsdata ble kopiert. Den senere utvidelsen med konto-/kvotetilstand er også prøvd i isolert gjenoppretting med kontrollert lagringsadapter.

**Ikke aktivert:** Den nye cron-jobben, første faktiske produksjonskopi og den nye helsekomponenten blir først aktive når godkjent kode er publisert. Opprettet lagringsmål er ikke bevis for at produksjonen allerede har backup.

## Hendelse og kontrollert tilbakeføring

1. Åpne Drift, stans nye modellkall og noter hendelsestid, aktuell deployment, pakkehash og jobb-ID. Kontroller at stoppet faktisk er lagret. Ikke tøm kø eller meterregnskap.
2. Bruk jobboppslag og avregning. `unknown` betyr at leverandørkostnad er uavklart; det er ikke en gratis, trygg gjentakelse. Ikke frigi reservasjoner eller opprett en ny jobb for å skjule feilen.
3. Ved tilbakeføring: velg den **samlede** klient-/API-/køpakken. Behold database og nøkler. Skjemaendringene er additive; ikke rull kundedatabasen bakover som del av en kodefeil.
4. En versjon eldre enn denne driftskontrollen kjenner ikke databasepausen. Den kan bare brukes med **sin egen deployment-konfigurasjon** satt til `FELLESTALL_SVEN_ENABLED=false`. Da svarer API 404 og arbeider 503 uten å kvittere bort meldinger. Endring av prosjektvariabelen omskriver ikke en historisk deployments miljø. Lag derfor en stengt beredskapsdeployment fra den gamle, kontrollerte pakken før den eventuelt får domenet. Hvis dette ikke kan bekreftes, ikke promoter gammel aktiv kode.
5. Før modellen åpnes igjen: kontroller privat innhold, kvoter, uavklart forbruk, jobb-ID-er, faktisk køtrigger og helserapport. Avgjør uavklarte kall mot leverandørens måling. Åpne først når ansvarlig kan bekrefte resultatet.

`scripts/deploy/release-rollback-test.mjs <tidligere pakke> <kandidat>` øver dette lokalt med to eksakte pakker og samme database. Den kontrollerer filer/innhold, beholdt saldo og ukjent forbruk, stoppet gammel API/arbeider og ny API etter tilbakebytte. Det brukes ingen modell eller ekstern e-post. En slik lokal øvelse erstatter ikke registrering og kontroll av den faktiske beredskapsdeploymenten før lansering.

## Gjenoppretting etter datatap

1. Stans skriving og sletting. Ta en **fersk** kryptert slettelogg fra gjeldende system før det erstattes. Sletteloggen inne i et gammelt arkiv vet ikke hva som er slettet siden. Bevar nøkkelgrunnlaget sikkert og separat fra arkivet.
2. Finn siste verifiserte manifest i administrasjonen. Bruk privat nedlasting med dedikert Blob-nøkkel i operatørmiljøet, ikke som kommandolinjeargument. Nedlasting krever URL og SHA-256 fra manifestet.
3. Gjenopprett først til en ny lokal, isolert base. Verktøyet har ingen produksjons-URL-modus og overskriver ikke en eksisterende målmappe. Eksempel:

```sh
node scripts/customer/backup.mjs download /privat/sven.backup.json
node scripts/customer/backup.mjs erasures /privat/fersk-slettelogg.json
# SVEN_ERASURE_LEDGER_FILE peker på den ferske sletteloggen.
node scripts/customer/backup.mjs verify-recovery /privat/sven.backup.json /privat/ny-isolert-base
```

4. `verify-recovery` gjenoppretter konto- og kvotegrunnlaget uten økter. `verify-restore` gir fortsatt utilgjengelige testidentiteter for en ren innholdsundersøkelse. Begge setter modellkjøring på pause. Slettede kontoer og ressurser filtreres gjennom fersk slettelogg; politiske profilfelter med tilbaketrukket samtykke gjeninnføres ikke. Påbegynte/ukjente modellkall må avstemmes, og globale kvoter står på `recovery-review`.
5. Kontroller innhold, nøkkeltilgang, passordhash, slettinger, kvoter og faktisk leverandørforbruk før et mål kan vurderes for produksjon. Daglig appbackup gir opptil ett døgns datatap; en eldre kvotekopi er heller ikke oppdatert leverandørkostnad. Ingen automatisk gjenåpning eller gjenavspilling av køen er tillatt.
6. Hvis en fersk slettelogg ikke kan skaffes etter totalt datatap, behold målet isolert og kundetilgang stengt. Ikke presenter et gammelt arkivs slettelogg som fersk. Denne kopien er et ekstra, kontrollert gjenopprettingsspor; databaseleverandørens eventuelle PITR og gjenopprettingsvindu må kontrolleres i den faktiske kontoavtalen.

Lokale backup-/slettelogger opprettes med 0600 og overskriver ikke eksisterende filer. Retensjonsjobben rydder avregnet/rejisert måling etter 90 dager, slettelogger etter 90 dager, utgåtte økter/engangslenker og gamle innloggingsbegrensere. Uavklart forbruk slettes ikke automatisk. Det kan gå ett daglig vedlikeholdsintervall fra aldersgrensen passeres til raden ryddes.

## Personvern og gjenværende kontofakta

Personvern- og bruksvilkår beskriver faktisk konto, privat innhold, Anthropic, søk, vedlegg, ukryptert lokal utboks, delte kopier og oppbevaring/sletting. Registreringen lenker til begge tekstene. Frivillige politiske profilfelter krever et særskilt, versjonert samtykke med servertidspunkt; serveren avviser lagring uten samtykke. Tilbaketrekking tømmer begge felter atomisk, uten å slette øvrig profil, og føres i sletteloggen. Samtykket er ikke et samtykke til å laste opp vilkårlige følsomme dokumenter.

**Juridisk identitet er bekreftet 2. desember:** Fjord Insight AS, organisasjonsnummer 938 411 247, er lagt inn som tilbyder og behandlingsansvarlig i begge tekster. [Leverandørgrunnlaget kontrollert 2. desember](sven-leverandorer.md) dokumenterer standard-DPA-er og relevante overføringsbestemmelser. Det kreves ikke en ekstra generell signeringsrunde når DPA allerede inngår i standardvilkårene. Eventuelle avvik i kontoavtaler og faktisk databaseoppsett kontrolleres før utrulling. Køarbeideren er `iad1`, mens API og privat Blob er `fra1`; ikke lov at all behandling skjer i EØS.

**Beslutning 3. desember:** Simen ønsker ingen global app-/Anthropic-månedsgrense og ingen kvote på administratorbruk. Det tidligere forslaget om 250/200 USD er trukket; leverandørgrense er ikke et lanseringskrav. Produksjonsoppsettet skal ha `globalMonthlyNano: null` og `adminUnlimited: true`, med de godkjente kundekvotene. Appen endrer ikke Anthropic-kontoens egne begrensninger. Global kostnad, reservasjoner og målinger registreres fortsatt; nødstopp og sperre ved uavklart forbruk er driftskontroller, ikke månedlige kostnadstak. Testmiljøets midlertidige 2 USD-budsjett beholdes separat.

Betalingsvilkår og betalingsbehandling fullføres med betalingskoblingen til slutt. Gratis 1 USD intern månedsramme/Sonnet, betalt 8 USD per abonnementsperiode/Sonnet og Opus til 314 NOK eks. mva., og påfyll 49 NOK eks. mva. per 1 USD ramme uten utløp er godkjent 2. desember. Flere rammer kan velges samtidig; antall, pris og kapasitet valideres på serveren før en fremtidig betalingskobling kan kreditere noe.

Kilder kontrollert 1. desember: [Anthropic: oppbevaring](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data), [Anthropic: trening](https://privacy.claude.com/en/articles/7996868-is-my-data-used-for-model-training), [Datatilsynet: særlige kategorier](https://www.datatilsynet.no/rettigheter-og-plikter/virksomhetenes-plikter/om-behandlingsgrunnlag/spesielt-om-sarlige-kategorier-av-personopplysninger), [Datatilsynet: overføringsgrunnlag](https://www.datatilsynet.no/rettigheter-og-plikter/virksomhetenes-plikter/overforing-av-personopplysninger-ut-av-eos/overforingsgrunnlag/).
