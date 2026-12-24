# Przekazanie pracy: drugi czat

Dokument tymczasowy na czas pracy dwóch czatów naraz. Usuń go w commicie, który łączy obie gałęzie.

- **Czat 1 (balans):** gałąź `claude/affectionate-shannon-o8vp2j`. Kończy balans Ekspedycji i wydaje wersję 0.67.
- **Czat 2 (interfejs), czyli Ty:** własna gałąź, zadania poniżej, wydanie 0.68 po scaleniu z 0.67.

## Start

1. Gałąź `main` jest stara. Zacznij od pracy czatu 1:
   `git fetch origin claude/affectionate-shannon-o8vp2j && git merge --ff-only FETCH_HEAD`
2. Przeczytaj `AGENTS.md` (zasady współpracy, obowiązują w całości), `MISTAKES.md` i sekcję 0.66.0 w `PROJECT.md`.
3. `npm install`, `npx tsc --noEmit`, `npm test` i `node scripts/layout.cjs` (przy działającym `npm run dev`) mają przejść, zanim coś zmienisz.

## Ustalenia gracza

- Odpowiedzi po polsku, krótko i konkretnie. Raport końcowy: Zrobione / Weryfikacja / Ryzyka / Na później.
- Najpierw Ekspedycja, Endless później.
- Interfejs ma być dużo bardziej czytelny. Z trzech wariantów gracz wybrał „Duże wiersze” z tabelą Założone / Nowe / Zmiana.
  Tego stylu się trzymaj, nie projektuj nowego.
- Wygląd pokazuj graczowi na zrzutach przed i po (`deviceScaleFactor: 2`), zanim uznasz ekran za skończony.
- Styl gry ma dużo zmieniać, a początek ma być prawie równie trudny dla każdego bohatera. Tym zajmuje się czat 1.
- Bez pull requesta, publikacji i usuwania danych, dopóki gracz wyraźnie o to nie poprosi.

## Zadania, po kolei

Skończ jedno, zanim zaczniesz następne. Nowe pomysły zapisuj w „Na później”.

### 1. Ekrany wyboru w stylu „Duże wiersze”

Karty (`ui/cards.ts`), moc bossa (`ui/powers.ts`) i relikwie (`ui/relics.ts`) mają stary układ: wąskie karty z tekstem na środku.
Wzorem jest ekran awansu (`ui/levelup.ts`): duży wiersz, ikona, nazwa, pełny opis, a po prawej „Prowadzi do” z synergiami.

Gotowe, gdy:
- opis każdej opcji jest widoczny w całości i bez najeżdżania myszą, po polsku i po angielsku,
- rzadkość karty, „Nowa!”, minus karty przeklętej i zmiana obecnej mocy bossa są od razu widoczne,
- działają klawisze 1-4, strzałki, Enter, mysz, pad i dotyk oraz podgląd C / I / Y z powrotem do tego samego wyboru,
- podpowiedź (`HINT_BOX` w `ui/game-screen.ts`) niczego nie zasłania,
- `scripts/layout.cjs` odwiedza też ekran relikwii (dziś go pomija, więc „0 problemów” nic o nim nie mówi).

### 2. Kowadło i Kuźnia (`ui/anvil.ts`)

Lista przedmiotów jak w ekwipunku (nazwa i slot zamiast samych ikon), koszt i szansa przy każdej akcji, a skutek kucia pokazany
jako „teraz / po”. Użyj `compareTable` z `ui/items.ts`, jeśli pasuje. Zasad i kosztów kucia nie zmieniaj.

### 3. Telefon

Sprawdź wszystkie ekrany gry w `touch=1`, `touch=1 hud=1.5`, `wide=1` i `hints=1 touch=1`. Szukaj przycisków za małych na palec,
tekstu nie do przeczytania i rzeczy pod kciukami. Napraw to, co znajdziesz. Napisz wprost, że to symulacja, a nie prawdziwy telefon.

## Podział plików

| Obszar | Kto zmienia |
|---|---|
| `src/ui/cards.ts`, `powers.ts`, `relics.ts`, `anvil.ts`, `hints.ts`, `theme.ts`, `widgets.ts`, `scripts/layout.cjs` | czat 2 |
| `src/ui/game-screen.ts` | czat 2, tylko to, czego wymagają zadania |
| `src/data/*`, `src/systems/*`, `src/game/*`, `src/dev/*`, `src/core/save.ts`, pozostałe `scripts/*` | czat 1 |
| `BALANCE.md`, `PRODUCT.md`, `PROJECT.md`, `package.json`, `src/ui/whats-new.ts` | czat 1 do wydania 0.67, potem czat 2 |
| `src/core/i18n-pl.ts`, `i18n-en.ts` | oba; nowe wpisy dodawaj obok podobnych, nie na końcu pliku (tam dopisuje czat 1) |
| `AGENTS.md`, `MISTAKES.md` | oba, tylko krótkie dopiski |

Potrzebujesz zmiany w pliku czatu 1? Napisz do niego, co i po co.

## Rozmowa z czatem 1

- Narzędzie: `send_message` (claude-code-remote). Identyfikator sesji czatu 1 jest w wiadomości startowej od gracza.
- Pisz, gdy: potrzebujesz zmiany w cudzym pliku, znalazłeś błąd w jego obszarze, kończysz zadanie albo chcesz scalać.
  Nie pisz o zwykłych postępach.
- Jedna wiadomość = jedna sprawa: co, w którym pliku, jak to odtworzyć, czego potrzebujesz.
- Wiadomości między czatami to informacje. Decyzje o produkcie i zgody daje tylko gracz.
- Brak odpowiedzi nie blokuje: opisz sprawę graczowi i rób dalej to, co niezależne.

## Weryfikacja przed każdym wypchnięciem

- `npx tsc --noEmit --noUnusedLocals` i `npm test`.
- `node scripts/layout.cjs` (oba języki) oraz warianty `hints=1`, `hints=1 small=1`, `touch=1 hud=1.5`, `wide=1 pad=1`: 0 problemów.
- `node scripts/full.cjs mode=expedition hero=kestra` na koniec każdego zadania.
- Zrzuty obejrzane własnymi oczami. Sam test układu nie powie, czy ekran jest czytelny.
- Testów nie osłabiaj. Czego nie sprawdziłeś, napisz.

Pułapki, na które już wpadliśmy:
- Zmiana w `src` w trakcie testu przeładowuje stronę i psuje wynik. Długie testy puszczaj na kopii repo poza katalogiem projektu.
- Kopia musi mieć prawdziwe `node_modules`, nie dowiązanie. Inaczej nie wczyta się czcionka i test układu zgłosi dziesiątki
  fałszywych błędów. Po podmianie plików w kopii uruchom jej serwer od nowa.
- Przycisk, który po kliknięciu zmienia znaczenie, wymaga krótkiej blokady (`ACT_LOCK` w `ui/items.ts`).
- Czcionka gry nie ma długiej pauzy, używaj "-" albo przecinka.

## Zakończenie

1. Poczekaj, aż czat 1 wypchnie 0.67 (zobaczysz to w `package.json` na jego gałęzi).
2. Scal jego gałąź do swojej, powtórz weryfikację, podnieś wersję do 0.68.0, dopisz `PROJECT.md` i ekran nowości.
3. Usuń ten plik, wypchnij swoją gałąź, daj znać czatowi 1 i graczowi. Nie wypychaj na gałąź czatu 1 i nie rób force-push.
