# Monitorizarea site-urilor din hub-ul Blueprint — contract v1

Hub-ul (pagina „Monitorizare” din adminul Blueprint) întreabă fiecare site, la
cinci minute, două lucruri: **merge?** și **ce s-a stricat?** Site-ul doar
răspunde; nu trimite nimic nicăieri din proprie inițiativă. Documentul acesta
spune exact ce răspunde un site și ce face hub-ul cu răspunsul. Tot ce e aici
este gratuit: fără servicii externe, fără SMS.

Folderul acesta (`monitoring-kit/`) conține:

| Fișier | La ce folosește |
| --- | --- |
| `CONTRACT.md` | documentul de față |
| `monitor-kit.ts` | **originalul** piesei comune, pentru site-urile cu backend TypeScript |
| `monitor-kit.cjs` | aceeași piesă, generată pentru backend CommonJS simplu (`node build.mjs`) |
| `monitor-kit.test.cjs` | testele piesei (`node --test`) |
| `conformance.mjs` | verifică un site pornit: răspunde cum cere contractul? |
| `demo-site.cjs` | un site de probă, pentru încercat hub-ul fără un site adevărat |
| `browser-reporter.js` | opțional: trimite erorile din browser către serverul propriu al site-ului |

Piesa comună se copiază neschimbată în fiecare site. Ce ține de un site anume
(ce verificări are, unde își ține fișierele) stă în fișierul care o apelează.

## 1. Răspunsul public: „merge?”

`GET /api/health` — fără cheie, fără detalii.

- `200` și `{ "ok": true }` cât timp serverul și baza lui de date răspund.
  Câmpuri în plus sunt permise (`"site"`, `"service"`), dar nimic sensibil.
- orice altceva (alt cod, `ok` diferit de `true`, niciun răspuns în 10 secunde)
  înseamnă **căzut**.
- antet `Cache-Control: no-store`, ca niciun proxy să nu servească un „ok” vechi.

Un site care are deja o adresă de sănătate o poate păstra pe a lui; hub-ul
primește adresa la înregistrarea site-ului.

## 2. Sumarul protejat: „ce s-a stricat?”

`GET /api/monitor/summary` cu antetul `Authorization: Bearer <cheia site-ului>`.

- fără cheie sau cu una greșită: `401` și `{ "error": "unauthorized" }`;
- site fără cheie configurată (sau mai scurtă de 32 de caractere): `404` —
  sumarul este oprit, restul site-ului merge normal;
- cheia nu este acceptată niciodată în adresă (`?key=`), doar în antet;
- `?hours=N` (1–168, implicit 24) alege fereastra de timp.

Răspuns `200`:

```json
{
  "contract": 1,
  "site": "mamayah",
  "time": 1796630400000,
  "hours": 24,
  "checks": [
    { "id": "database", "label": "Baza de date", "ok": true, "detail": "" },
    { "id": "worker", "label": "Sarcinile de fundal (cron)", "ok": false, "detail": "ultima rulare acum 47 min" }
  ],
  "incidents": [
    {
      "kind": "server_error",
      "summary": "POST /api/checkout → 500",
      "detail": "TypeError @ checkout.js:212",
      "count": 3,
      "firstAt": 1796626800000,
      "lastAt": 1796630100000
    }
  ],
  "dropped": 0
}
```

- `time`, `firstAt`, `lastAt`: ceasul site-ului, în milisecunde.
- `checks`: stări care țin **acum** (baza de date, cronul, e-mailurile). `ok:
  false` înseamnă „e o problemă în clipa asta”; când se rezolvă, revine singur
  la `true`. Fiecare site își alege verificările; `id` rămâne stabil.
- `incidents`: întâmplări din fereastra cerută, grupate după `kind` +
  `summary`, cele mai recente primele, cel mult 50 de grupuri. `count` este
  numărul din fereastră, nu de la începutul lumii.
- `kind`: `server_error` (răspuns 5xx), `browser_error`, `job_failed`,
  `email_failed`, `payment_unclear` sau `other`. Litere mici, cifre și `_`.
- `dropped`: câte notări a refuzat site-ul fiindcă veneau prea multe deodată
  (aproximativ, de la ultima repornire).

### Ce nu are voie să apară în sumar

Nimic personal și nimic secret: fără adrese de e-mail, nume, telefoane,
adrese, conținut de formulare, parametri din adresă, cookie-uri, chei, adrese
IP, texte de eroare ale furnizorilor (plăți, SMTP, bază de date). Piesa comună
taie singură parametrii din adrese, maschează identificatorii din căi (`:id`),
adresele de e-mail (`[email]`), numerele lungi (`[nr]`) și șirurile lungi de
tip cod (`[cod]`). Cine notează ceva de mână cu `record()` scrie doar ce a
eșuat, nu pentru cine.

## 3. Erori din browser (opțional)

`POST /api/monitor/browser-error`, JSON de cel mult 2 KB:
`{ "message", "source", "line", "column", "path" }`.

- se păstrează doar rapoartele venite de pe același site (antetul `Origin`);
- răspunsul este mereu `204`, orice s-ar fi întâmplat;
- zgomotul obișnuit este aruncat („Script error.”, extensii de browser);
- pe dispozitivul vizitatorului nu se stochează nimic și nu se trimite nimic
  care să-l identifice; cel mult trei rapoarte la o încărcare de pagină.

Se pune doar acolo unde front-end-ul stă în același proiect și are un singur
fișier de intrare. Altfel se sare peste el.

## 4. Ce ține site-ul minte

Un fișier mic lângă fișierele private ale site-ului
(`monitor-incidents.jsonl`, cel mult 2 × 256 KB, cel mult 30 de notări pe
minut pe proces). Fără tabel nou și fără migrare: evidența merge și când
tocmai baza de date a căzut. Hub-ul este cel care păstrează istoricul; dacă
fișierul se pierde la o reinstalare, nu se pierde nimic important.

## 5. Cum se leagă un site

1. Copiază `monitor-kit.ts` (backend TypeScript) sau `monitor-kit.cjs`
   (CommonJS) în sursele backendului, neschimbat.
2. Creează monitorul o singură dată:

   ```js
   const { createMonitor } = require("./monitor-kit.cjs");
   const monitor = createMonitor({
     site: "calul-alb",                      // numele scurt din hub
     key: process.env.MONITOR_KEY,           // gol = sumar oprit
     dir: path.join(STORAGE, "monitor"),     // folder cu drept de scriere, în afara site-ului public
     origin: process.env.SITE_URL,           // pentru rapoartele din browser
     checks: [
       { id: "database", label: "Baza de date", critical: true,
         run: async () => { await pool.query("SELECT 1"); } },
     ],
   });
   ```

3. Leagă-l în aplicația Express, în ordinea asta:

   ```js
   app.use(monitor.watch);                               // primul middleware: notează orice răspuns 5xx
   app.get("/api/health", monitor.health);               // sau păstrează adresa existentă + monitor.quiet(res)
   app.get("/api/monitor/summary", monitor.summary);     // înainte de orice zid de autentificare
   app.post("/api/monitor/browser-error", monitor.browserError); // opțional
   // ... rutele site-ului ...
   app.use(monitor.errorHandler);                        // chiar înaintea handlerului de erori al site-ului
   ```

4. Pentru sarcini programate (cron): `await monitor.wrap("nume", () => job())`
   marchează rularea și notează eșecul; `monitor.beatCheck("nume", minute,
   "Etichetă")` este verificarea care pică atunci când sarcina n-a mai rulat.
5. Pentru orice alt eșec care merită știut:
   `monitor.record("email_failed", "Confirmarea rezervării nu a plecat")`.
6. Adaugă `MONITOR_KEY=` în exemplul de `.env` și în documentația de operare.
7. Pornește site-ul local și rulează verificatorul:

   ```powershell
   $env:MONITOR_KEY = "<cheia locală de test, minimum 32 de caractere>"; node conformance.mjs http://127.0.0.1:PORT --write
   ```

**Răspunsuri 5xx date intenționat.** Multe site-uri răspund 503 pentru o
stare normală („comenzile sunt închise”, „stoc epuizat luna aceasta”,
„formularul nu este încă disponibil”, „plata nu este configurată”). Acestea
nu sunt incidente și ar umple evidența la fiecare vizitator. Acolo unde
site-ul își construiește răspunsurile proprii (clasa lui de erori „de
aplicație”, pagina de mentenanță), cheamă `monitor.quiet(res)` înainte să
răspundă. Rămân incidente doar erorile neașteptate. Verifică asta rulând
testele existente ale site-ului și uitându-te ce a ajuns în fișierul de
evidență: nu trebuie să conțină niciun răspuns dat cu bună știință.

Reguli pentru verificări: una scurtă, una singură interogare, fără efecte.
Returnează `true`, un text (merge, cu o notă), `{ ok: false, detail: "3
netrimise" }` sau aruncă o eroare. Fiecare are 3 secunde la dispoziție.
`critical: true` înseamnă că hotărăște și răspunsul public de sănătate.

## 6. Ce face hub-ul

- Ține lista site-urilor (nume, adresa de sănătate, adresa sumarului, cheia) și
  permite adăugarea altora din admin. Cheia se generează în hub, se arată o
  singură dată și se pune în `.env`-ul site-ului ca `MONITOR_KEY`.
- La cinci minute, o rulare scurtă și finită (cron), fără procese permanente:
  întreabă sănătatea fiecărui site (o a doua încercare după câteva secunde
  înainte să-l declare căzut), apoi sumarul, dacă site-ul are unul.
- Starea unui site: **merge**, **are probleme** (o verificare cu `ok: false`
  sau sumarul nu răspunde) sau **căzut**.
- Anunță la schimbarea stării, reamintește rar cât timp ține (după o oră, apoi
  la șase ore) și trimite „și-a revenit” la final.
- Erorile noi (`incidents` cu `lastAt` mai nou decât ce știa) vin într-un
  singur mesaj pe site, cel mult unul pe oră.
- Canale: e-mail către adresa dezvoltatorului și, dacă este legat, un bot de
  Telegram. Ambele gratuite.
- Un site fără sumar (doar adresa de sănătate) este urmărit doar ca „merge /
  căzut” — așa se poate adăuga orice site, chiar fără piesa comună.

## 7. Schimbări

Orice schimbare incompatibilă crește `contract`. Hub-ul acceptă câmpuri în
plus și tratează lipsa unui câmp ca „necunoscut”, nu ca eroare a site-ului.
