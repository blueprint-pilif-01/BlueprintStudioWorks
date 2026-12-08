# Monitorizare: hub-ul din admin

Pagina **Admin → Monitorizare** (`/admin/monitoring`) urmărește site-urile
clienților. La fiecare cinci minute, un script pornit de cron întreabă fiecare
site „mergi?” și, dacă site-ul are piesa comună de monitorizare
(`monitoring-kit/`), îi cere și lista de erori recente. Ce se strică apare pe
pagină și pleacă pe e-mail și, opțional, pe Telegram.

Hub-ul doar **întreabă** site-urile; ele nu trimit nimic singure. Ce trebuie
să răspundă un site este scris în `monitoring-kit/CONTRACT.md`.

## Ce trebuie făcut o singură dată

### 1. Variabilele din `backend/.env`

| Variabilă | La ce folosește |
| --- | --- |
| `MONITOR_SECRET` | Încuie cheile site-urilor în baza de date. Minimum 32 de caractere. Se generează o dată cu `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"` și nu se mai schimbă: dacă o schimbi, cheile păstrate nu mai pot fi citite și trebuie apăsat „Cheie nouă” la fiecare site. |
| `MONITOR_ALERT_EMAIL` | Adresa la care pleacă alertele (prin SMTP-ul deja configurat). Mai multe adrese se despart cu virgulă. Goală = fără alerte pe e-mail, iar pagina spune asta. |
| `TELEGRAM_BOT_TOKEN` | Opțional. Tokenul primit de la @BotFather. Gol = fără Telegram. |

Linkul din mesaje („Deschide pagina Monitorizare”) se face din `FRONTEND_URL`,
care există deja.

Tokenul, secretul și adresa se păstrează în configurația privată a aplicației.

### 2. Tabelele

În Hostico → **Setup Node.js App** → aplicația Blueprint → **Run JS script**, folosește
`monitor:setup:check` pentru verificarea bazei și a utilitarelor PostgreSQL.
La instalarea inițială, `monitor:setup:apply` creează un backup privat, verifică
arhiva și adaugă într-o tranzacție cele cinci tabele și cei doi indecși.

### 3. Linia de cron din cPanel

Din **Run JS script**, `monitor:cron:prepare` pregătește configurația privată și execută
o rundă cu mediul restrâns pe care îl va avea cron. Repetă pregătirea după schimbarea
variabilelor de monitorizare, PostgreSQL sau SMTP din cPanel.

Pentru instalarea Blueprint din Hostico, intervalul este `*/5 * * * *`.

```
cd /home/fhythxnc/backend && NODE_ENV=production UV_THREADPOOL_SIZE=1 /usr/bin/timeout -k 3s 115s /home/fhythxnc/nodevenv/backend/18/bin/node --v8-pool-size=1 -r ./scripts/monitor-cron-env.cjs scripts/monitor-poll.js >> /home/fhythxnc/monitor-poll.log 2>&1
```

- La schimbarea versiunii de Node sau a directorului aplicației, actualizează
  comanda cu executabilul și directorul indicate în **Setup Node.js App**.
- Scriptul este **finit**: întreabă fiecare site o dată și se închide. Nu
  rămâne nimic pornit între rulări, nu e nevoie de worker sau de PM2.
- Un blocaj PostgreSQL împiedică suprapunerea rundelor. Pe Hostico,
  limita externă este de 115 secunde, cu încă trei secunde pentru oprire.
- Configurația privată `backend/.monitor-cron.json` păstrează numai variabilele
  necesare care diferă între cPanel și fișierele dotenv ale aplicației.
- Fișierul `monitor-poll.log` primește câte un rând doar când s-a trimis o
  alertă sau când ceva nu a mers; în rest rămâne gol. În el apare și adresa la
  care s-a trimis e-mailul, așa că ține-l în afara folderului public (ca în
  exemplu). Poate fi șters oricând.

La verificarea din **Run JS script**, rezultatul unei runde reușite cu cinci site-uri
este `[monitor] 5 of 5 sites checked, 0 hub errors`. În dashboard, „Verificare
automată” indică ultima rundă terminată.

Coduri de ieșire: `0` gata (sau altă rulare era deja în curs), `1` ceva din
hub nu a mers (de exemplu baza de date sau tabelele lipsă), `2` nu a apucat
toate site-urile, `3` oprit de limita de patru minute.

### Ce nu poate face hub-ul

**Hub-ul nu se poate anunța pe el însuși.** Dacă se oprește cron-ul, serverul
sau baza de date a hub-ului, nu mai pleacă nicio alertă, nici despre asta.
Singurul semn este pe pagină: un avertisment galben când verificarea automată
nu a mai rulat de peste 15 minute. Merită o privire din când în când.

## Cum adaugi un site

1. **Adaugă site** → nume (cum vrei să apară în alerte) și adresa site-ului,
   de exemplu `https://exemplu.ro`. Căile sunt completate deja: `/api/health`
   și `/api/monitor/summary`.
2. „Nume scurt” se face singur din nume (`calul-alb`). De preferat același
   cu numele pe care și-l dă site-ul în piesa de monitorizare (`site`); hub-ul
   îl folosește doar ca etichetă.
3. Dacă site-ul nu are încă piesa comună, debifează „Site-ul are sumarul cu
   erori”: va fi urmărit doar ca „merge / nu răspunde” și nu primește cheie.
4. După „Adaugă”, pagina arată **o singură dată** linia `MONITOR_KEY=...`.
   O copiezi în mediul site-ului (cPanel → Setup Node.js App → Environment
   variables, sau `.env`-ul site-ului) și repornești aplicația lui.
5. „Verifică acum” spune pe loc dacă hub-ul și site-ul se înțeleg.

Cheia este făcută de hub, se păstrează încuiată în baza de date și nu mai
poate fi văzută după ce închizi panoul. Dacă se pierde: **Cheie nouă** și o
înlocuiești în site (până atunci site-ul apare „cu probleme”).

Se acceptă numai adrese `https://`. Hub-ul nu urmează redirecționări: adresa
trebuie să fie cea finală (cu sau fără `www`, cum răspunde site-ul).

Celelalte butoane: **Pauză** (site-ul este verificat și afișat, dar nu anunță
nimic; bun în timpul unei mutări sau al unei lucrări), **Șterge** (dispare din
monitorizare împreună cu istoricul lui de erori).

## Site-uri găsite automat

Hub-ul nu poate ghici adresa unui site: el doar întreabă, deci trebuie să știe
pe cine. Adminul știe deja adrese de site-uri din două locuri, și de acolo
pornește căutarea:

- **fișele clienților**: adresele de site trecute de tine la un client;
- **statisticile de vizite**: fiecare vizită vine cu adresa site-ului pe care
  s-a întâmplat (se iau cele cu cel puțin 5 vizite în ultimele 30 de zile).

Fiecare adresă este întrebată pe numele simplu, pe `www.` și pe `api.` (multe
site-uri își țin API-ul acolo): `/api/health` și `/api/monitor/summary`
**fără cheie**. Un site care are piesa comună de monitorizare se recunoaște
după felul în care refuză a doua cerere (`401 unauthorized`, sau
`404 not_found` cât timp nu are încă o cheie). Merge și la site-urile care
și-au păstrat propriul răspuns de sănătate.

Căutarea pornește singură când deschizi pagina (cel mult o dată la șase ore)
și oricând apeși **Caută acum**. Ce găsește apare sus, la „Site-uri găsite
automat”, cu **Adaugă** (formularul vine completat: nume, adresă, nume scurt)
și **Ascunde** (nu mai este propus).

Ce rămâne de mână, o dată pe site: **cheia**. Hub-ul o face și o arată la
adăugare, dar nu are cum să o scrie în găzduirea site-ului; o copiezi tu în
mediul lui. Fără acest pas un site găsit poate fi urmărit doar ca „merge / nu
răspunde” (debifezi sumarul la adăugare).

Limite:

- este găsit doar un site a cărui adresă adminul o știe deja (din fișa
  clientului sau din vizite) și care are piesa pe căile obișnuite. Un site
  care nu apare în niciunul din cele două locuri, sau cu API-ul pe alt
  domeniu decât `www.`/`api.`, se adaugă de mână, cu **Adaugă site**;
- nimic nu este adăugat și nicio cheie nu este făcută până nu apeși tu
  „Adaugă”. Adresele din statistici vin dintr-un loc în care poate scrie
  oricine (statisticile sunt publice la intrare), așa că **uită-te la adresă
  înainte să adaugi**: trebuie să fie un site de-al tău;
- din același motiv căutarea întreabă doar nume publice, prin `https`, fără
  redirecționări, niciodată domeniul hub-ului, cel mult 30 de adrese o dată.
  Fișele clienților și statisticile de vizite sunt doar citite; codul lor nu
  a fost atins.

## Telegram

Un bot nu poate scrie unui număr de telefon; scrie doar într-un chat pe care
l-ai deschis tu cu el. De aceea legarea se face cu un cod, fără niciun număr.

1. În Telegram, deschide **@BotFather**, trimite `/newbot`, alege un nume și
   un nume de utilizator care se termină în „bot”.
2. Pune tokenul primit în `backend/.env`, pe linia `TELEGRAM_BOT_TOKEN=`, și
   repornește aplicația (cPanel → Setup Node.js App → Restart).
3. Pe pagina Monitorizare apasă **Leagă Telegram**. Apar botul și un cod
   valabil 10 minute.
4. Deschide botul în Telegram și apasă „Start” (linkul din pagină trimite
   codul singur) sau scrie-i codul.
5. Înapoi pe pagină, **Verifică**. Botul îți scrie „Gata…” și de atunci
   alertele vin și acolo.

**Trimite un mesaj de probă** există pentru fiecare canal. **Dezleagă** oprește
Telegramul. Botul trebuie să fie folosit doar de hub (fără webhook și fără alt
program care îi citește mesajele), altfel codul de legare nu este găsit.

## Când anunță și când tace

Regulile sunt făcute să fie liniștite:

- **La schimbare de stare:** „nu răspunde”, „are probleme”, „și-a revenit”
  (cu durata). Un site este declarat căzut abia după a doua încercare, la
  circa 15 secunde de prima.
- **Reamintire** cât timp problema durează: după o oră, apoi la fiecare șase
  ore.
- **Erori noi** (cele pe care hub-ul nu le-a mai văzut): un singur mesaj pe
  site, cel mult o dată pe oră, cu fiecare eroare și de câte ori a apărut.
- La **primul sumar** al unui site nou, erorile deja existente sunt doar
  ținute minte, nu anunțate.
- Un site **în pauză** nu anunță nimic.
- Fiecare eveniment pleacă o dată pe fiecare canal pornit. Dacă niciun canal
  nu a reușit să-l trimită, se încearcă din nou la rularea următoare.

Câteva alegeri făcute ca să nu sune degeaba:

- Un site care are probleme chiar de la prima verificare (de obicei cheia
  nepusă încă) este arătat pe pagină, dar anunțat abia la reamintirea de o
  oră, dacă între timp nu s-a rezolvat.
- Trecerea din „nu răspunde” în „are probleme” nu are mesaj separat;
  următoarea reamintire spune starea de atunci.

Stările de pe pagină:

| Pe pagină | Ce înseamnă |
| --- | --- |
| Merge | Site-ul răspunde și toate verificările lui sunt bune. |
| Are probleme | Site-ul răspunde, dar o verificare a lui a picat sau sumarul nu a putut fi citit. Motivul este scris sub nume. |
| Nu răspunde | Adresa de sănătate nu a răspuns bine de două ori la rând. |
| Încă neverificat | Abia adăugat; așteaptă prima verificare. |

Motive întâlnite des la „Are probleme”:

- „sumarul a refuzat cheia (cod 401)”: cheia din site nu este cea din hub →
  **Cheie nouă** și pune-o în site.
- „sumarul nu există (cod 404)”: site-ul nu are `MONITOR_KEY` (piesa comună
  ține sumarul stins fără cheie) sau calea sumarului este greșită.

Istoricul de erori și jurnalul de mesaje se păstrează 90 de zile.

## Probă pe calculatorul tău

Totul local, fără niciun site adevărat:

1. În `backend/.env` (local): `MONITOR_SECRET` completat; `MONITOR_ALERT_EMAIL`
   și `TELEGRAM_BOT_TOKEN` pot rămâne goale.
2. `cd backend`, `npm run db:migrate`, apoi `npm run dev`. În alt terminal, în
   rădăcina proiectului: `npm run dev`. Deschide `/admin/monitoring`.
3. **Adaugă site**: nume „Demo”, adresa `http://127.0.0.1:4099` (adresele
   `http://` sunt primite numai pentru `127.0.0.1` și `localhost`, și niciodată
   pe server). Copiază cheia arătată.
4. Pornește site-ul de probă cu acea cheie (PowerShell):

   ```
   $env:DEMO_KEY="cheia-aratata-de-hub"; $env:DEMO_SITE="demo"; node monitoring-kit/demo-site.cjs
   ```

5. „Verifică acum” → **Merge**. Apoi, în browser:
   - `http://127.0.0.1:4099/boom` face o eroare; la rularea următoare apare la
     „Erori recente” și pleacă mesajul cu erori noi;
   - `http://127.0.0.1:4099/break` strică verificarea „Baza de date” → **Nu
     răspunde**; `http://127.0.0.1:4099/mend` o repară → „și-a revenit”.
6. O rulare ca a cron-ului: `cd backend`, `npm run monitor:poll -- --verbose`.

Căutarea automată nu are ce găsi local: ea întreabă doar nume publice prin
`https`, iar site-ul de probă este pe `127.0.0.1`. Regulile ei sunt acoperite
de teste.

## Teste

```
cd backend
npm test
```

Testele pentru reguli, sumar, chei, adrese, căutarea automată și Telegram nu
au nevoie de nimic.
Cele două care pornesc hub-ul de la un capăt la altul folosesc PostgreSQL-ul
**local** și își fac singure două baze separate
(`blueprint_monitor_test_poller`, `blueprint_monitor_test_api`); refuză să
ruleze dacă `DB_HOST` nu este `localhost`. Niciun test nu trimite e-mail
adevărat și niciunul nu atinge Telegram.

Piesa comună are testele ei: `cd monitoring-kit`, `node --test`.

## Unde este codul

| Ce | Unde |
| --- | --- |
| Scriptul de cron | `backend/scripts/monitor-poll.js` |
| Verificarea unui site și o rundă întreagă | `backend/lib/monitor/poller.js` |
| Regulile de alertă | `backend/lib/monitor/rules.js` |
| Textele mesajelor | `backend/lib/monitor/messages.js` |
| Citirea sumarului | `backend/lib/monitor/summary.js` |
| Cereri păzite (https, fără redirecționări, 256 KB, 10 s) | `backend/lib/monitor/http.js` |
| Cheile site-urilor (AES-256-GCM) | `backend/lib/monitor/crypto.js` |
| E-mail și Telegram | `backend/lib/monitor/channels.js`, `telegram.js` |
| Site-uri găsite automat | `backend/lib/monitor/discover.js` |
| Tabele | `backend/lib/monitor/schema.js` (chemat din `scripts/migrate-db.js`) |
| API de admin (`/api/admin/monitor`) | `backend/routes/monitor.js`, `backend/controllers/monitorController.js` |
| Pagina | `src/pages/admin/monitoring.tsx` |
| Piesa comună pentru site-uri și contractul | `monitoring-kit/` (preluată neschimbată) |
