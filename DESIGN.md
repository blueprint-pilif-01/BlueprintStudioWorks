---
name: Blueprint Studio Works — Dashboard
description: Planșele de lucru pentru administrarea studioului și portalul clientului.
colors:
  rail: "#0b1f4d"
  ground: "#eef3fa"
  sheet: "#ffffff"
  ink: "#0f1730"
  rule: "#c5d3e8"
  action: "#1548b8"
  cyan: "#00d0ff"
  dark-rail: "#071433"
  dark-ground: "#0a1a3f"
  dark-sheet: "#0f2554"
  dark-ink: "#eef4ff"
typography:
  title:
    fontFamily: "Sora, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.2
  body:
    fontFamily: "Poppins, system-ui, sans-serif"
    fontSize: "0.9375rem"
    lineHeight: 1.5
rounded:
  title-block: "2px"
  status: "3px"
  control: "4px"
spacing:
  page-gap: "1.25rem"
  mobile-gap: "1rem"
---

# Dashboardul Blueprint Studio Works

## Overview

Fiecare pagină din administrare și din portalul clientului este o planșă de proiect. Cartușul arată unde te afli, iar prima secțiune răspunde la întrebarea cu care ai intrat. În „Azi”, administratorul vede ce așteaptă un răspuns. În „Acasă”, clientul vede ce are de făcut și etapa la care a ajuns proiectul.

## Colors

Folosește variabilele `--bp-*` din [dashboard.css](src/components/dashboard/dashboard.css). Tema deschisă pune foi albe pe o grilă albastră. În tema închisă, fondul și foile au nuanțe distincte de bleumarin, cerneala devine deschisă, iar acțiunea principală devine cyan. În ambele teme, previzualizarea contractului și suprafața de semnare rămân albe.

Verdele indică un rezultat bun, chihlimbarul o așteptare și roșul o problemă. Scrie starea lângă indicator, de exemplu „așteaptă semnătura”. Folosește o linie întreruptă pentru a doua serie din graficul de vizite și hașuri pentru etapa în lucru.

## Typography

Sora marchează titlurile și cifrele din cartuș. Poppins susține lectura mesajelor, formularelor și explicațiilor. Folosește monospațiere pentru coduri de planșă, numere de contract și date compacte. Păstrează majusculele spațiate pentru adnotările scurte din cartuș și capetele de tabel. Scrie acțiunile în română, cu diacritice și un verb concret.

## Layout

- De la 900 px, navigarea ocupă o coloană de 15,5 rem. Conținutul se derulează independent. Planșa standard are maximum 76 rem, iar varianta lată are maximum 96 rem.
- Sub 900 px, antetul deschide meniul complet. Bara de jos oferă cele cinci destinații principale ale rolului. Păstrează spațiu pentru zona de siguranță a telefonului.
- Așază codul, titlul și câteva valori relevante în `TitleBlock`. Sub 1100 px, celulele cu valori trec pe rândul următor. Listele și formularele se rearanjează în aceeași ordine în care se citesc.
- Grila are pasul de 24 px și o linie mai puternică la 120 px. Pune textul lung pe suprafața unei foi. Pentru o secțiune cu multe file, derulează orizontal doar banda de file și adu fila selectată în zona vizibilă.

## Elevation & Depth

Liniile fine separă foile, rândurile și celulele. Un fundal întunecat translucid marchează deschiderea meniului mobil sau a panoului „Contract nou”. Păstrează animațiile scurte și respectă preferința pentru mișcare redusă.

## Shapes

Cartușele au colțuri aproape drepte, controalele au o rotunjire discretă, iar etichetele de stare ocupă lățimea textului. Sigla din meniu folosește o variantă WebP de 320 × 70 px, redimensionată din [sigla originală a proiectului](public/logoblueprint.png). Folosește pictogramele Lucide deja prezente. O acțiune reprezentată doar prin pictogramă are nevoie și de un nume accesibil.

## Components

| Componentă | Când o folosești |
|---|---|
| `Page`, `TitleBlock`, `Sheet` | Pentru cadrul paginii, identitatea planșei și gruparea unui singur subiect. |
| `Status`, `StageLine` | Pentru starea curentă și succesiunea etapelor. Afișează aceleași denumiri în rezumat și în detaliu. |
| `Tabs`, `TabPanel`, `TabLinks` | Pentru secțiuni în aceeași pagină sau pentru navigarea între rute înrudite. La filele locale, săgețile mută focusul, iar Enter sau Spațiu activează selecția. |
| `Field`, `Button`, `ConfirmButton` | Pentru etichete și erori lângă câmp, acțiuni în curs și confirmarea în același rând a unei retrageri. |
| `Panel`, `ModalLayer` | Pentru sarcini scurte care păstrează lista în fundal. Escape închide panoul, iar pagina din spate rămâne inactivă cât timp panoul este deschis. |
| `Loaded`, `Empty`, `Notice` | Pentru încărcare, liste goale și rezultate. Lângă o eroare recuperabilă apare acțiunea disponibilă. |

Componentele comune sunt în [kit.tsx](src/components/dashboard/kit.tsx), iar destinațiile fiecărui rol sunt în [dashboard-nav.ts](src/components/dashboard/dashboard-nav.ts). Interacțiunile de tastatură urmează modelele WAI pentru [dialoguri](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) și [file](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/).

## Do's and Don'ts

Pornește o pagină nouă de la sarcina utilizatorului. Folosește cifre din proiect, păstrează acțiunea lângă obiectul ei și verifică cea mai lungă etichetă în ambele teme. Pentru revizie vizuală, compară cu [capturile din mediul local de probă](Claude%20outputs/dashboard/dupa/). Acestea folosesc conturile demonstrative ale studioului.
