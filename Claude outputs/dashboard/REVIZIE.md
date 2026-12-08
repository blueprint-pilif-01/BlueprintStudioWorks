# Revizia dashboardului · 7 decembrie 2026

Am revizuit cele 33 de capturi de administrator și cele 17 capturi de client. Cartușul, ierarhia acțiunilor și stările proiectului sunt coerente în cele două teme. La 375, 768 și 1440 px, paginile verificate în Chrome se încadrează în lățimea ecranului. Pe telefon, benzile cu multe file se pot derula separat.

| Ecran | Rezultat verificat |
|---|---|
| [Rezumatul clientului](dupa/admin-03-client-rezumat.png) | Tariful recurent apare „pe lună”. Etichetele de stare ocupă lățimea textului. |
| [Etapele pe telefon](dupa/admin-25-client-etape-telefon.png) | Deschiderea directă a secțiunii aduce fila „Etape” în cadru, inclusiv după încărcarea fonturilor și a contoarelor. |
| [Monitorizare](dupa/admin-11-monitorizare.png) | Defecțiunea formularului de programări apare o singură dată. Eticheta și explicația rămân lizibile și pentru înregistrarea demo în formatul vechi. |
| [Semnarea în tema închisă](dupa/client-21-semnare-noapte.png) | Previzualizarea afișează o linie pentru numele proiectului lăsat gol. Completarea și golirea câmpului actualizează imediat documentul. |
| [Contract nou](dupa/admin-05b-contract-nou.png) | Tab și Shift+Tab păstrează focusul în panou. Escape îl închide și readuce focusul pe butonul de deschidere. Meniul de telefon respectă același comportament și se închide la trecerea pe desktop. |

Am verificat și editorul de șabloane, semnătura prestatorului, pachetele, jurnalul, conturile, schimbarea temei și validarea unui mesaj gol. Capturile provin din aplicația locală, cu API-ul și datele demonstrative ale probei. Imaginile de pagină întreagă extind zona derulabilă pentru a include și conținutul de sub primul ecran.

Am corectat ulterior generarea PDF-ului pentru contracte cu diacritice. Am semnat un contract fictiv pe Node 18 și am verificat vizual diacriticele și stilurile textului în PDF. Corectura a fost publicată pe Hostico. [Verificările de publicare](../monitorizare/PUBLICARE-HOSTICO-2026-12-07.md)

Regulile vizuale pentru continuarea dashboardului sunt în [DESIGN.md](../../DESIGN.md).
