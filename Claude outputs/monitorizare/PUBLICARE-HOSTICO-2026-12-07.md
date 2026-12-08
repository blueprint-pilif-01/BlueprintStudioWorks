# Publicarea pe Hostico · 7 decembrie 2026

Am publicat cele șase proiecte din lista de modificări a lui Claude pentru care am identificat un serviciu activ în contul Hostico. Am verificat fiecare domeniu după publicare și am păstrat copii ale fișierelor înlocuite.

| Site | Verificare în producție | Verificare locală înainte de publicare |
|---|---|---|
| Calul Alb · lacalulalb.ro | Pagina principală și pagina de Revelion se deschid. API-ul meniului a întors opt categorii, iar verificarea de disponibilitate a confirmat conexiunile la baza de date și la serverul de e-mail. | 24 de teste. Am pornit backendul din arhiva de publicare cu PostgreSQL și SMTP de probă. |
| Liceul Baptist · ltbtm.ro | Pagina principală, programul și cele șase pagini raportate în monitorizare răspund cu HTTP 200 și conținut HTML. Meniul de navigare este disponibil prin API. | 10 teste de monitorizare și autentificare și 12 teste API. Am verificat și randarea și hidratarea paginilor CMS. |
| Biserica Vertical · biserica-vertical.ro | Backendul raportează stare bună. Lista de evenimente publice răspunde cu o listă goală validă. | 201 teste. Am pornit backendul actualizat cu o bază SQLite de probă. |
| Federația CEAS · federatiaceas.ro | Backendul raportează stare bună. Ruta unui eveniment inexistent returnează răspunsul aplicației după interogarea bazei. | 381 de teste. Am citit prin API un eveniment fictiv publicat în PostgreSQL. |
| MAMAYAH · mamayah.ro | API-ul de stare răspunde. Inspecția din procesul de producție a confirmat 22 de tabele, nouă migrări aplicate și schema catalogului. Magazinul afișează „În curând”. | 276 de teste de backend și 158 de teste în browser. Am verificat și pachetul cu dependențele de producție. |
| Blueprint Studio Works · blueprint-studio-works.ro | „Azi” și „Site-uri” încarcă date. API-ul pachetelor și conexiunea pentru e-mail răspund. Monitorizarea verifică automat cele cinci site-uri configurate. | 70 de teste pe Node 18. Am semnat local un contract fictiv și am verificat vizual diacriticele și stilurile în PDF. |

La Calul Alb, prima extragere a făcut fișierele frontend inaccesibile prin HTTP. Am corectat permisiunile și am verificat din nou paginile și conținutul exact al pachetului JavaScript publicat.

Testele live au folosit operațiuni de citire. Plățile, trimiterile reale de e-mail, autentificarea cu un cont nou și semnarea unui contract real nu au fost testate în producție.

## Reverificare live · 7 decembrie, ora 14:06 (România)

Am deschis paginile principale ale celor șase site-uri în Chrome la 375 și 1440 px. Toate au afișat conținut, fără depășirea lățimii ecranului și fără imagini vizibile defecte. Toate cele șase API-uri de stare au răspuns cu HTTP 200. Calul Alb a confirmat și conexiunile PostgreSQL și SMTP, iar API-urile Liceului au livrat datele paginii principale și 31 de intrări în meniul de navigare. MAMAYAH afișează „În curând” și păstrează catalogul închis.

La Blueprint am găsit o eroare React la accesarea directă cu bară finală a paginilor de prețuri, contact, proces și termeni. Aplicația folosește acum aceeași cale ca pagina HTML generată și păstrează parametrii și ancora din adresă. După publicare am verificat toate cele zece pagini publice în Chrome, cu titlurile și adresele canonice proprii, fără erori JavaScript. Pentru prețuri am verificat și lățimile de 375 și 768 px. Toate cele 91 de fișiere servite corespund exact pachetului publicat. Copia pentru revenire este în directorul privat al contului, în `Blueprint-public-rollback-routes-20261207.zip`.

## Monitorizarea centrală Blueprint

Migrarea a rulat prin „Run JS script” în aplicația Node.js 18.20.8 din Hostico, pe PostgreSQL 10. Scriptul a verificat arhiva privată a bazei de producție și a creat cinci tabele și doi indecși într-o tranzacție. Arhiva este în directorul privat al aplicației, `backend/private-backups/monitor-vgapwC/before.dump`. Procedura de restaurare a fost probată separat pe date de test.

Calul Alb, Liceul Baptist, Biserica Vertical, Federația CEAS și MAMAYAH au fiecare o cheie proprie. Proba din mediul de cron a raportat cinci site-uri verificate și zero erori ale colectorului. În cPanel este configurată o singură rulare la cinci minute, cu o limită externă de 115 secunde. Dashboardul a afișat și o colectare automată ulterioară cu toate cele cinci site-uri funcționale. Pentru Telegram mai este necesară asocierea unui chat.

## Liceul Baptist · paginile raportate în monitorizare

Am confirmat cele cinci răspunsuri HTTP 500 înainte de corectură. Rendererul paginilor CMS apela o funcție de browser pe server. Am folosit în randarea pe server biblioteca de filtrare HTML existentă în backend. Pentru „Rapoarte și strategii” am corectat diferența dintre adresa cu bară finală și cea folosită de server la generarea HTML-ului.

După publicare, „Rapoarte și strategii”, „Bilanțuri contabile”, „Anticorupție”, „Achiziții publice”, „Arhiva” și „Legislație olimpiadă” au răspuns cu HTTP 200 atât la adresa publică, cât și prin ruta de randare. Toate cele 12 deschideri verificate în Chrome la 375 și 1440 px au afișat conținut fără erori JavaScript. Cele 50 de fișiere frontend servite corespund exact pachetului publicat. Arhiva privată pentru revenire este `LTBTM-public-pages-before-20261207.zip`.

## Alte proiecte din lista lui Claude

Garmedi și Selectrik sunt găzduite la alți furnizori. Pentru Printomagia nu am identificat un serviciu corespunzător în contul Hostico.
