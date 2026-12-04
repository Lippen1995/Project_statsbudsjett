# Publisering med mobil og Sven

Den eksisterende Vercel-workflowen er klargjort i PR #90 for å bruke [den samlede pakken](sven-produksjonspakke.md). Endringen er ikke aktiv før godkjent merge. Ingen workflow er startet og ingen produksjonsinnstilling er aktivert av dette arbeidet.

## To pakkemåter og vern mot tap av mobil

Production i `vercel-mirror.yml` kjører fortsatt bare fra `main` og i det eksisterende beskyttede GitHub-miljøet `vercel-migration`. Den bruker samme ferdigbygde offentlige nettsted fra `gh-pages` som før. Kontrollen leser `https://fellestall.no/mobil/customer-source.json` før pakking og på nytt før eventuell promotering:

- Før første mobilpublisering kan den eksisterende statiske pakken brukes.
- Med `FELLESTALL_SVEN_RELEASE_ENABLED=true` må den samlede mobil-/Sven-pakken bygges. Manglende privat kilde eller lesetilgang stopper løpet; det finnes ingen statisk reservepakke i denne grenen.
- Når produksjonen har en registrert mobilklient, avvises den statiske pakkemåten. En senere datapublisering kan dermed ikke bruke dette løpet til å fjerne mobil og Sven.
- Nettverksfeil, uventet HTTP-status, ugyldig metadata eller dirty kildeversjon stopper publisering. Det siste nettstedet blir stående. En 404 betyr at den registrerte mobilstien ennå ikke er publisert.

En lesekontroll 1. desember bekreftet at dagens produksjon ikke har den registrerte mobilklienten. Den kontrollen brukte ingen database, e-post eller modell. I Cloud krever den lokale kommandoen miljøets HTTP-proxy:

```sh
node --use-env-proxy scripts/deploy/publication-plan.mjs plan
```

## Privat kilde for CI

Den kanoniske klienten ligger på Sites sin private Git-server. Den eksisterende GitHub-workflowen har ikke tilgang dit. Det nye løpet støtter derfor et **privat GitHub-speil** som CI-inngang, med den samme Git-commiten `55bfa030951d4736a0c06e50eb62e35a387f7640`. Speilet er ikke opprettet og kilden er ikke overført. Repo og tilgang må avklares og konfigureres før løpet kan brukes.

I `vercel-migration` trengs:

| Innstilling | Type | Bruk |
| --- | --- | --- |
| `FELLESTALL_MOBILE_REPOSITORY` | GitHub-variabel | `eier/repo` for det private speilet. |
| `FELLESTALL_MOBILE_READ_TOKEN` | Beskyttet GitHub-hemmelighet | Separat lesetilgang til innholdet i bare dette private repoet. Verdien legges direkte i GitHub. |
| `FELLESTALL_SVEN_RELEASE_ENABLED` | GitHub-variabel | Settes til `true` først når samlet publisering skal brukes og lanseringskravene er bestått. |

Workflowen kontrollerer med GitHubs API at repoet finnes, at tokenet har lesetilgang, og at repoet faktisk er privat før utsjekking. `actions/checkout` er låst til en gjennomgått commit, henter eksakt klient-SHA og bevarer ikke tokenet i Git-konfigurasjonen. Klientkilden og pakkene lastes ikke opp som offentlige CI-artefakter og legges ikke på `gh-pages`.

Kildeverktøy, offentlig bygg og privat klient sjekkes ut som søskenkataloger. Det offentlige bygget tas ut med `git archive`, uten Git-metadata. Dette lar pakkeren kontrollere ren kode uten at den private utsjekken gjør serverrepoet dirty. Pakkeren bekrefter fortsatt både original klientref og klientens sporede innhold; et annet speil-commitnummer kan ikke erstatte den registrerte commiten.

## Preview før merge

Manuell `workflow_dispatch` med `target: preview` og `promote: false` kan kjøre fra PR-grenen. Standardvalget ved manuell kjøring er Preview. Automatisk gjenbruk fra datapubliseringen har fortsatt Production som standard og krever `main`. Uventede miljøvalg og Preview med promotering tillates ikke av jobbvilkåret.

Preview bruker alltid samlet pakking, det separate GitHub-miljøet `preview-deploy` og egen kø for workflowens samtidighet. Den henter ikke Neon Production-forbindelsen, kjører ikke administratorens production-provisjonering og har ingen promotering eller domeneflytting. `verify-preview` kontrollerer alle mobilfiler, ruting og gjestesperre, men prøver ikke administratorens produksjonsdatabase og driftshelse. Disse kontrollene beholdes i Production-grenen.

Før første Preview-kjøring skal `preview-deploy` være opprettet med påkrevd reviewer som godkjenner den eksakte PR-commiten før tilgang til hemmeligheter. Legg separat `VERCEL_TOKEN` for riktig team/prosjekt, `FELLESTALL_MOBILE_READ_TOKEN` og repo-variabelen i dette miljøet. Det produksjonsbeskyttede miljøet skal ikke gjenbrukes for PR-kode. Ingen slik Preview-kjøring er startet. [Vercels Preview-oppsett](sven-preview.md) må også ha isolert database, kundehemmelighet, modellnøkkel, testkvoter og Resend-oppsett.

Det eksisterende workflow-navnet finnes allerede på `main`; den manuelle kjøringen velger PR-refen med den nye Preview-grenen. Dette gir en vei til faktisk CI-/plattformkontroll før PR #90 merges. Miljøbeskyttelse, privat repo/lesetilgang og kandidatens konkrete commit må bekreftes før dispatch.

## Bygg, kontroll og aktivering

1. Kontroller publikasjonstype og privat kilde som beskrevet over.
2. Bevar eksisterende Neon-/adminoppsett. Bygg hele leveransen med mobil, kunde-/Sven-API, eksportressurser og køarbeider. Verifiser manifestet før opplasting.
3. Kjør det eksisterende produksjonsbygget med `--prebuilt --prod --skip-domain`. Domener flyttes først ved det separate promoteringstrinnet.
4. Kontroller det faktiske statiske outputet, inkludert **alle mobilfiler**, mot utrullingen. Kontroller at en telefon får riktig mobil-HTML, at 307 og spørringsparametere beholdes og at Sven enten krever kundeøkt eller er eksplisitt deaktivert.
5. Kontroller mobilvernet på nytt, og promoter bare etter beståtte kontroller når `promote` er valgt. Registrer serverref, klientref og digest i GitHub-oppsummeringen. Private filer og miljøhemmeligheter inngår ikke i oppsummeringen.

`FELLESTALL_SVEN_RELEASE_ENABLED` velger **pakking** i GitHub. `FELLESTALL_SVEN_ENABLED=true` i Vercel Production velger **modellaktivering**. De er separate valg. En 404 på Sven-ruten i en ellers gyldig pakke betyr fortsatt at produksjonsaktivering gjenstår; det er ikke et bevis på en bestått live brukerreise.

## Kontrollbevis og det som gjenstår

Fem nye automatiserte prøver dekker blokkert statisk overskriving, samlet pakkemåte, Preview uten produksjonsoppslag, ukjent produksjonsstatus, privat repo/lesetilgang og avvist feil videresending, tapte parametere eller feil mobilinnhold. Preview beholder også adminsidens noindex/no-store, og Production krever fortsatt fungerende admin-API. Backendkontrollen og de fem avgrensede publiseringsprøvene består lokalt. Hele Preview-HTTP-verifikatoren og mobilreisen er også kjørt mot den faktiske lokale rene pakken fra `4983f65`. YAML, alle shelltrinn og actionlint 1.7.7 består. Lokal transport erstatter fortsatt Vercel i denne prøven.

Selve GitHub-/Vercel-publiseringen er ikke kjørt. Før SVEN-L08 kan lukkes må privat CI-kilde være konfigurert, den eksakte kandidaten bygges og kontrolleres i dette løpet, og faktisk køtrigger, migrering, levering og tilbakeføring prøves. [Preview-database og e-post](sven-preview.md) må fortsatt konfigureres for live brukerreise. Personvern, drift, fysisk mobiltest, pilot og betaling til slutt følger lanseringsplanen. PR #90 beholdes som utkast til hele leveransen er klar.
