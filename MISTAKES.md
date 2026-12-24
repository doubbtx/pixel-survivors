# Znane błędy i wnioski

Czytaj przed zmianą w danym obszarze. Tylko błędy, które się powtórzyły, były kosztowne albo łatwo je zrobić znowu.
Pełna historia wersji jest w [PROJECT.md](PROJECT.md).

**Jak dopisywać:** po naprawie dodaj wpis: objaw, przyczyna, zasada i sposób sprawdzenia. Jeśli wpis już istnieje, popraw go
zamiast dodawać drugi. Literówek i jednorazowych drobiazgów nie zapisuj.

## Zapis i wznowienie

### Nowy stan runu ginie po „Zapisz i wyjdź” (0.58, 0.59, 0.64.1, 0.65.1)
- **Objaw:** po wznowieniu znika premia albo wraca coś jednorazowego. W 0.65.1: „Moc run” i tarcza przepadały, zabity miniboss
  mapy elit pojawiał się drugi raz z nagrodą, a rzadki miecz losował się od nowa.
- **Przyczyna:** `Run.startLevel` zeruje pole, a `toSnapshot` / `fromSnapshot` go nie przenosi.
- **Zasada:** każde nowe pole w `Run`: czy po wznowieniu gracz straci coś zdobytego albo dostanie nagrodę drugi raz? Jeśli tak,
  zapisz je (stan poziomu w `stage`, opcjonalnie, z wartością domyślną dla starych zapisów).
- **Sprawdzenie:** test w `scripts/save.test.cjs` i `node scripts/full.cjs` (porównuje stan przed i po wznowieniu).

### Wznowienie leczyło gracza (0.65.1)
- **Objaw:** z premią do maks. HP każde „Zapisz i wyjdź” → „Kontynuuj” dodawało 25-40 HP, aż do pełna.
- **Przyczyna:** `recomputeStats` dodaje HP, gdy rośnie maksimum, a wczytanie nakłada premie od nowa.
- **Zasada:** HP z zapisu ustawiaj na końcu `fromSnapshot`, po wszystkich premiach.

### `Infinity` nie przetrwa JSON
- Zapisuje się jako `null`. Premie „do końca poziomu” (`Buff.t = Infinity`) zamieniaj jawnie w obie strony. Test musi przechodzić
  przez `JSON.stringify`, bo samo `fromSnapshot(toSnapshot())` tego nie wykryje.

### Nagrody w kolejce nie wchodzą do zapisu (0.58, 0.59)
- `pendingLoot`, `pendingCards`, `pendingLevels` i `pendingPowers` nie są w zapisie. Nie zapisuj trwającego poziomu, gdy coś czeka
  (`owed` w `ui/game-screen.ts`).

## Grafika

### „Brak sprite'a” przerywa grę (0.29.4, 0.63.1)
- **Przyczyna:** usunięta ikona przy podmianie grafiki albo złożona nazwa, której nikt nie zarejestrował (Buty Burzy Strzał z minami).
- **Zasada:** po zmianie ikon porównaj listę kluczy przed i po. Nowa kombinacja broni i efektu wymaga sprawdzenia nazwy sprite'a.
- **Sprawdzenie:** bot albo `scripts/full.cjs` (rysuje ekrany w trakcie gry).

### Efekt niewidoczny w bloku `fancy`
- Pełne efekty są wyłączone od 0.30.1. Nowe efekty rysuj poza tym blokiem.

## Balans i pomiary

### HP bossów liczone z obrażeń w tłum (0.62.1, 0.63)
- **Objaw:** miniboss albo boss aktu 3 z miliardami HP, nie do pokonania.
- **Przyczyna:** `Run.dpsEma` obejmuje wybuchy w tłumie: bot miał 99 mln, a w samego bossa 0,7 mln.
- **Zasada:** do celów pojedynczych używaj `Run.bigDps()` i górnego limitu (`BAL.bossTtk.maxMul`).

### Efekty, które wywołują same siebie (0.58, 0.60, 0.63.1)
- **Objaw:** wybuchy po zabójstwie, reakcje i trucizna robią większość obrażeń, a gracz może stać w miejscu.
- **Zasada:** obrażenia z efektów oznaczaj jako wtórne (`DamageOpts.proc`, `PCT_SOURCES`), bez krytyka, `onHit` i kolejnych wybuchów.

### Bot to nie gracz
- Bot nietykalny (`god=1`) sprawdza zawartość i stabilność, nie trudność. Długie walki z bossem u niego nie dowodzą, że problem mają ludzie.
- Śmiertelny bot w Endless ginie zwykle po 1-2 minutach, więc o późnej grze nic nie mówi.
- Porównuj na stałych ziarnach ([BALANCE.md](BALANCE.md)). Pojedynczy run to za mało.

## Teksty

### Polski kawałek w angielskiej grze i odwrotnie (0.58, 0.62.1, 0.65.1)
- **Przyczyna:** napis składany z części albo polskie słowo bez ogonków, którego `tr` nie rozpoznaje.
  W 0.65.1 nazwa sklejona z „ +” (`${nazwa} +`) omijała słownik.
- **Zasada:** nowe napisy po angielsku, wpis w `core/i18n-pl.ts` dla każdego kawałka osobno. Nazwę z danych tłumacz przed sklejeniem: `${tr(nazwa)} +`.
- **Sprawdzenie:** `node scripts/layout.cjs` i `missing` w raporcie bota.

## Interfejs

### Przypadkowy wybór nagrody (0.50.1, 0.58, 0.62)
- **Przyczyna:** klawisz z walki albo mysz w spoczynku trafia w kartę zaraz po otwarciu okna.
- **Zasada:** nowe okno wyboru ma opóźnienie (`OVERLAY_DELAY`), `Input.guardCombat`, a mysz zmienia zaznaczenie dopiero po ruchu.
  Z drugiej strony karta ma działać za pierwszym kliknięciem.

### Podpowiedzi opisują ekran, którego już nie ma (0.66)
- **Przyczyna:** po przebudowie UI teksty nadal mówiły „lista pod portretem” i „ikony na dole karty”, a ramka podpowiedzi stała
  na nowych przyciskach. Domyślny test układu ma podpowiedzi wyłączone, więc tego nie widział.
- **Zasada:** po zmianie układu puść też `node scripts/layout.cjs hints=1` (oraz z `touch=1`) i przeszukaj `ui/hints.ts`, `ui/help.ts`
  i `game/tutorial.ts` pod kątem opisów miejsc na ekranie.

### Przycisk zmienia działanie pod palcem (0.66)
- **Przyczyna:** po „Załóż” ten sam przycisk staje się „Zdejmij”, więc podwójne stuknięcie cofało wybór; „Rozłóż” przeskakiwało na
  następny przedmiot.
- **Zasada:** po działaniu, które zmienia zaznaczenie albo znaczenie przycisku, daj krótką blokadę (`ACT_LOCK` w `ui/items.ts`).

### Drugi klik trafia w inny przedmiot (0.68)
- **Objaw:** podwójny klik w „Rozłóż” na kowadle rozkładał też następny przedmiot, bo lista przesunęła się pod kursorem.
- **Zasada:** w czasie blokady ignoruj też kliknięcia, a ruch myszy rozpoznawaj po zmianie pozycji (samo naciśnięcie też odświeża jej czas).

## Praca i narzędzia

### Test układu sprawdza inny ekran, niż myśli (0.68)
- **Przyczyna:** przypadkowy awans albo łup otwierał się przed właściwym oknem, więc „0 problemów” dotyczyło innego ekranu.
- **Zasada:** krok w `scripts/layout.cjs` podaje oczekiwany stan (`on:`), a wcześniejsze kroki czyszczą doświadczenie i kolejki nagród.
  Dane testowe zmieniaj razem ze strukturą w grze (ekran końca pokazywał `NaN`, bo test podawał stare pola `killedBy`).

### „Zacięcie” z testu bywa winą bota
- W 0.65.1 bot stał godzinami w Skarbcu, bo uciekał wolnym golemom poza zasięg broni. Zanim zmienisz grę, sprawdź pozycje i HP
  wrogów w czasie: jeśli HP spada, to nie blokada.

### Edycja `src` w trakcie testu przerywa bota
- Vite przeładowuje stronę. Długie testy uruchamiaj na kopii projektu z osobnym portem (`URL_GAME=http://localhost:5175/`).
- To samo robi zmiana `package.json` i `tsconfig.json` oraz druga kopia repo wewnątrz projektu (np. `.claude/worktrees/`
  innego agenta): przeładowanie przerwało pomiar dwa razy (0.65.1). Kopia do testów musi leżeć poza katalogiem projektu.
- Kopia z dowiązanym `node_modules` nie wczyta czcionki (Vite 403), więc `scripts/layout.cjs` zgłosi ponad 100 fałszywych nakładek (0.60, 0.65.1).
  Test układu uruchamiaj na głównym serwerze albo z prawdziwym `node_modules`.

### Ten sam test, inne wyniki przy tym samym ziarnie (0.65.1)
- **Przyczyna:** `performance.now` w oknach wyboru (blokada losowania) i w dźwiękach oraz `Math.random` przy wczytaniu strony.
- **Zasada:** test bez rysowania podmienia zegar na zegar gry i ustawia ziarno przed wczytaniem strony (`scripts/players.cjs`).
  Zanim porównasz wersje, puść to samo dwa razy i sprawdź, czy wyniki są identyczne.

### Dokumentacja rozjeżdża się z kodem (0.65)
- `AGENTS.md` podawał wersję zapisu 10, gdy w kodzie była 13, i nie znał kilkunastu plików. Przy zmianie `SAVE_VERSION`, stanów
  ekranu gry albo dodaniu pliku w `src` popraw mapę projektu w tym samym commicie. Liczby zawsze sprawdzaj w kodzie.
