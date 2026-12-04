# Leverandører og driftskontroll før lansering

Kontrollert **2. desember 2026**. Dette dokumenterer standardavtaler, faktisk oppsett og kontrollgrenser for punkt 4 i lanseringsarbeidet. Simen har bekreftet at tilbyder og behandlingsansvarlig er **Fjord Insight AS, organisasjonsnummer 938 411 247**. Dette er lagt inn i vilkår og personvern. Innstillinger vi ikke har tilgang til blir ikke registrert som verifisert.

## Avtalegrunnlag

Standard databehandleravtaler er del av leverandørenes tjenesteavtaler. En ekstra signeringsrunde er ikke et generelt lanseringskrav for disse standardavtalene. Kontoeier må bekrefte hvem som er avtalepart og om en særavtale gjelder.

| Leverandør | Bruk og opplysninger | Avtalegrunnlag kontrollert | Overføring og avgrensning |
| --- | --- | --- | --- |
| Vercel | Nettsted, API, kryptert kø, private sikkerhetskopier og tekniske driftsdata | [Vilkår](https://vercel.com/legal/terms) innlemmer [DPA](https://vercel.com/legal/dpa). DPA inneholder relevante standard personvernbestemmelser (SCC). | API og privat Blob er satt til Frankfurt (`fra1`); køarbeideren er US East (`iad1`). Europeisk region er ikke et løfte om utelukkende EØS-behandling. |
| Neon / Databricks | Konto, sikker passordhash, privat innhold og forbruksregnskap | Neons [produktskjema](https://neon.com/platform-terms), oppdatert 14. oktober 2026, viser til Databricks [MCSA](https://www.databricks.com/legal/mcsa). MCSA punkt 4.1 innlemmer [DPA](https://www.databricks.com/legal/dpa). | Det faktiske databaseprosjektets region og gjenopprettingsvindu er ikke lest gjennom dagens Sensitive-variabel. De må kontrolleres i kontoen; vi antar ikke en region fra kode eller domenenavn. |
| Anthropic | Relevant chat, filutdrag/bilder, kildearbeid og forbruksmåling | [Commercial Terms](https://www.anthropic.com/legal/commercial-terms), del C, innlemmer [DPA](https://www.anthropic.com/legal/data-processing-addendum). DPA del I innlemmer relevante SCC. | Kommersiell API-behandling, ikke forbrukerchat. Ingen trening etter standardvilkårene. Normal API-oppbevaring er inntil 30 dager, med dokumenterte unntak. Ingen avtale om nulloppbevaring er verifisert. |
| Resend | Innloggingsadresse og engangslenke ved bekreftelse/passordbytte | [Vilkår](https://resend.com/legal/terms-of-service) og [DPA](https://resend.com/legal/dpa) inngår i avtalen. DPA inneholder relevante SCC. [GDPR-siden](https://resend.com/security/gdpr) beskriver DPA som gjeldende for hver konto. | Kundepost er ikke aktivert i den verifiserte Vercel-konfigurasjonen. Ingen chat/vedlegg sendes fra appen til Resend. Verifisert avsender og konto må kobles til før faktisk utsending prøves. |
| Checkly | Offentlig helserapport og operatørens varslingsadresse | Eksisterende prosjekt har Checkly-nøkkel, konto-ID og aktivert varslingsflagg. | Proben mottar tjenestestatus, ikke kundedialog eller jobbdiagnostikk. Konfigurerte hemmeligheter beviser ikke at et varsel er levert. Alarmmottaker og faktisk levering kontrolleres i administrasjonen/Checkly ved utrulling. |

GitHub brukes til kode, offentlige publiseringer og administrasjonens arbeidsfiler. Private kundesamtaler og originalvedlegg skal ikke legges der.

## Avgrenset vurdering av overføringer

Formålet er å levere kontoen og den analysen kunden ber om. Selve kundeinnholdet krypteres før database-, kø- og backuplagring; appen kan dekryptere ved behandling. Konto- og ressursmetadata er også personopplysninger. Transport bruker TLS. Dette er ikke ende-til-ende-kryptering eller en garanti mot tilgang i serverkjøringen.

Til Anthropic sendes relevant innhold når oppdraget krever det. Politiske profilfelt legges ikke automatisk til modellkall. Kundepost inneholder bare adresse og nødvendig lenke. Driftsprober har fast offentlig svarformat; privat jobboppslag krever administrator. Dataminimering, separate kundesesjoner, eierskapskontroll, begrensede logger, slettelogg og utløpende backup inngår i tiltakene.

SCC og standardvilkår er dokumentert ovenfor. Et faktisk leverandørbytte, nye behandlingstyper, annen region eller en særavtale krever ny vurdering. Vi lover ikke generell EØS-behandling, nulloppbevaring eller at sletting hos Fellestall trekker tilbake et allerede sendt modellkall. Juridisk tilbyder er bekreftet. Databasekontoens faktiske innstillinger og eventuelle avvik i leverandørkontoenes avtalegrunnlag kontrolleres før utrulling.

## Faktisk produksjonsstatus

2. desember kl. **12:08 UTC** svarte `https://fellestall.no/api/health` med 200 og `Cache-Control: no-store`. Komponentene var nettsted, database/innlogging og **Svens arbeidsgrunnlag**. Dette er den eldre helsekontrollen; den dokumenterer ikke den nye kundechatten eller backupen.

`/api/sven/health` og `/api/sven/maintenance` svarte begge 404. Ny drift er dermed **ikke aktivert på produksjonsdomenet**. Gjeldende produksjonsdeployment er `dpl_Ao26paz7B8q4Rpmss4zwffqsVpxK`, fra main-commit `a8b386274af3ab789ad12668bc7e954f282d4aed`. Ingen domener er flyttet og PR #90 er ikke merget.

Prosjektet har en Sensitive `FELLESTALL_SVEN_BACKUP_BLOB_TOKEN` bare for Production, Sensitive `CRON_SECRET` og Checkly-tilgang. `FELLESTALL_STATUS_ALERTS_ENABLED` er `true`. Det finnes ingen produksjonsverdi for `FELLESTALL_SVEN_QUOTAS` i den kontrollerte listen. Klargjort lager og variabler er ikke bevis for en utført produksjonskopi.

## Det som må bekreftes av kontoeier

1. **Bekreftet 2. desember:** Fjord Insight AS, organisasjonsnummer 938 411 247. Kontakt er fortsatt `info@fjordinsight.com`.
2. **Avklart 3. desember:** Simen ønsker ingen global app-/Anthropic-månedsgrense og kvotefri administratorbruk. Den tidligere foreslåtte leverandørgrensen kreves derfor ikke før LIVE. Ingen innstilling hos Anthropic er endret. Faktisk kostnad og uavklart forbruk registreres fortsatt, og kundenes gratis-/betalingskvoter håndheves.
3. Databaseprosjektets region/gjenopprettingsvindu og at leverandørkontoene brukes av riktig avtalepart. Det er ikke nødvendig å sende nøkler eller laste opp standard-DPA-er til chatten.

Valgt appoppsett er uttrykkelig `globalMonthlyNano: null` og `adminUnlimited: true`; fravær av konfigurasjon regnes ikke som ubegrenset tilgang. [Arbeidsområdedokumentasjonen](https://platform.claude.com/docs/en/manage-claude/workspaces) beskriver at leverandørens eventuelle konto-/arbeidsområdegrenser fortsatt gjelder. Appen kan ikke oppheve disse. Sven bruker Messages API.

3. desember er `FELLESTALL_SVEN_QUOTAS` opprettet bare for Production med det valgte oppsettet og de godkjente 1/8 USD-kundekvotene. Tilbakelesing stemmer. Preview-verdien er uendret, og produksjonens modellbryter er fortsatt ikke konfigurert. Metadata og tilgjengelige integrasjoner er kontrollert på nytt: ingen Resend-nøkkel/verifisert avsender eller Preview-databasekobling er tilgjengelig. Vercel-forbindelsen har ingen tilkoblet database-/e-postconnector som kan fullføre dette oppsettet her.

## Kontroll ved godkjent utrulling

Den [eksisterende driftsrutinen](sven-drift.md) er gjennomføringsgrunnlaget. Kode og konfigurasjon ferdigstilles før produksjonsaktivering. Deretter kontrolleres:

- Den eksakte samlede pakken, driftssperren og kvoteverdiene. Gamle deployments beholder sitt eget miljø; en miljøendring oppdaterer ikke en historisk deployment.
- Første autentiserte vedlikehold: backup blir lest tilbake og får fersk verifisering i driftskontrollen. Cron ligger på 02:22 UTC.
- Helseproben sender en køpuls som mottas av den faktiske konsumenten. Helseruten utelater privat diagnostikk.
- Checkly har riktig mottaker og hyppig kontroll. Alarmens mottak/kvittering prøves kontrollert av operatøren; ingen testmelding er sendt til andre i denne arbeidsøkten.
- Beredskapsdeploymenten har modellkjøring stengt, og privat innhold/kvoter bevares ved tilbakeføring. Modellen åpnes først etter kontroll av hele brukerreisen.

Standardavtalenes ordlyd er undersøkt og juridisk tilbyder er oppgitt av kontoeier. Leverandørgrense, første faktiske kundebackup og reell alarmlevering er fortsatt faktiske driftskontroller, ikke en avkryssing i dette dokumentet.
