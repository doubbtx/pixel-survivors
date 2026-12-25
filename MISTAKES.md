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

### Wznowienie zmieniało maks. HP bossa (0.73)
- **Objaw:** po każdym „Zapisz i wyjdź” w walce boss miał inne maks. HP (w teście wyprawy 8,6 → 12,7 → 54,9 mln) i walka nie miała końca.
- **Przyczyna:** zapis trzymał tylko ułamek HP, a maksimum liczyło się od nowa z chwilowej siły zestawu (`powerMul`, `bigDps`).
- **Zasada:** ułamek w zapisie wystarcza tylko wtedy, gdy całość po wczytaniu wyjdzie taka sama. Inaczej zapisz też całość.
  Wynik „przerwany” z `full.cjs` sprawdź do końca, zanim uznasz go za skutek nietykalnego bota.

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

### Zapowiedź ataku zasłaniała bohatera (0.68)
- **Przyczyna:** wypełnienia obszarów rysowały się nad postaciami i sumowały. Pięciu Cierniaków celujących w gracza przykrywało go całkiem.
- **Zasada:** wypełnienie obszaru ataku rysuj pod postaciami (`areas` w `drawTell`), na wierzchu tylko obrysy i linie.
- **Sprawdzenie:** klatki z kilkoma wrogami celującymi w to samo miejsce, nie z jednym.

### Kamera zostawała na końcu poprzedniej mapy (do 0.71)
- `Run.startLevel` zerował gracza, ale nie `camX` / `camY`, więc pierwsza klatka mapy rysowała się i budowała podłoże w starym miejscu.
- **Zasada:** nowy stan widoku ustawiaj w `startLevel` razem z pozycją gracza. Przycięcie na wejściu mierz osobno dla pierwszej i drugiej klatki.

### Efekt niewidoczny w bloku `fancy`
- Pełne efekty są wyłączone od 0.30.1. Nowe efekty rysuj poza tym blokiem.

## Balans i pomiary

### HP bossów liczone z obrażeń w tłum (0.62.1, 0.63)
- **Objaw:** miniboss albo boss aktu 3 z miliardami HP, nie do pokonania.
- **Przyczyna:** `Run.dpsEma` obejmuje wybuchy w tłumie: bot miał 99 mln, a w samego bossa 0,7 mln.
- **Zasada:** do celów pojedynczych używaj `Run.bigDps()` i górnego limitu (`BAL.bossTtk.maxMul`).
- `dpsEma` myli się w obie strony: przy strażniku Lochu (0.75.1) zaniżało obrażenia w jeden cel ok. 4 razy, więc podłoga HP z niego nic nie dawała.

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

### Opis dostępny tylko pod myszą (0.77)
- **Objaw:** opis drogi na pasku znaków otwierało najechanie, więc na telefonie nie dało się go zobaczyć. Test układu z `touch=1` ruszał myszą i dopiero
  brak napisu to pokazał.
- **Zasada:** każde `hovered` z treścią potrzebuje stuknięcia. Nowy krok `m:` w `scripts/layout.cjs` na dotyku stuka naprawdę, więc puszczaj też `touch=1`.

### Drugi klik trafia w inny przedmiot (0.68)
- **Objaw:** podwójny klik w „Rozłóż” na kowadle rozkładał też następny przedmiot, bo lista przesunęła się pod kursorem.
- **Zasada:** w czasie blokady ignoruj też kliknięcia, a ruch myszy rozpoznawaj po zmianie pozycji (samo naciśnięcie też odświeża jej czas).

### Samouczek dostaje to, co Endless (0.70)
- **Przyczyna:** samouczek jest runem Endless, więc śmierć jego bossa otwierała dziesięć okien nagród i zmieniała mapę, a nowy
  gracz widział strzałki do sekretów. Test układu nie otwierał samouczka, więc nikt tego nie zgłosił.
- **Zasada:** nowy system trybu Endless (nagrody, zdarzenia, znaczniki na ekranie) sprawdza `run.scripted`.

### Mechanizm ratunkowy nagradza przeczekanie (0.67)
- **Przyczyna:** boss słabł z czasem, żeby pomóc słabym zestawom, a zyskiwał na tym ten, kto stał i się leczył. Cięcie leczenia
  i tarcz Aurela nic nie zmieniało (rozstęp bohaterów 31 → 38 punktów), dopóki długa walka nic nie kosztowała (→ 15).
- **Zasada:** gdy ktoś wygrywa za łatwo, najpierw zmierz, JAK wygrywa (czas walk, źródła leczenia), a dopiero potem tnij liczby.

### Odnawianie po zabójstwie bez limitu (0.67)
- **Przyczyna:** w tłumie zabójstwa padają co ułamek sekundy, więc „co 12. zabójstwo odnawia umiejętność” dawało Vesper
  nietykalność przez 74% aktów 2-3. Na starcie, przy małym tłumie, nie było tego widać.
- **Zasada:** każdy efekt „za zabójstwo” dostaje najkrótszy odstęp w sekundach. Sprawdzaj go w akcie 3, nie tylko w 1.

### Finał rozstrzygała wylosowana broń (0.67)
- **Objaw:** Rozwój pomagał w aktach 1-2, a w akcie 3 nie; Kestra i Ignara nie wygrywały go nigdy.
- **Przyczyna:** HP bossa było u wszystkich podobne, a obrażenia w jeden cel różniły się 200 razy (20 s albo pół godziny walki).
- **Zasada:** przy bossie mierz HP / obrażenia w jeden cel, osobno od obrażeń w tłum. Sam czas walki myli: słabe zestawy giną, zanim
  się wydłuży, a z większym Rozwojem dociera ich więcej. Dwie poprawki oparte na czasie walk trzeba było wycofać.

### Tryb łatwy słabł w kolejnych aktach (0.67)
- **Przyczyna:** odejmował stałą wartość od sumy premii wrogów. Gdy 0.67 dodała premie aktu 3, zamiast -40% obrażeń i -25% HP zostało -25% i -10%.
- **Zasada:** obietnica „o tyle mniej” to mnożnik całości, liczony na końcu. Nowa premia aktu albo mapy nie może jej osłabić.
- **Sprawdzenie:** `npm test` („tryb łatwy: w każdym akcie”).

### Jeden zestaw ziaren udawał poprawę (0.67)
- **Objaw:** wygrane Eksperta w pierwszej wyprawie „spadły” do 2 z 56, a na innych ziarnach było ich 7 z 24.
- **Przyczyna:** ziarno daje podobne szczęście wszystkim bohaterom (wygrane skupiały się w 2 ziarnach z 4), więc 7 bohaterów × 8 ziaren
  to bliżej 8 niż 56 niezależnych prób. Łącznie wyszło 9 z 80, tyle samo co przed zmianą (8 z 84).
- **Zasada:** porównuj wersje na tych samych ziarnach, a wynik podawaj z co najmniej dwóch zestawów. Przedział licz, losując całe ziarna.
  Lepiej dać więcej ziaren niż więcej bohaterów.

### Nowy stan walki nie trafia do zapisu (0.67)
- **Przyczyna:** wydarzenie poziomu i czas walki z bossem nie były w `RunSnapshot.stage`, więc „Zapisz i wyjdź” je kasowało.
- **Zasada:** stan, który zmienia zasady w trakcie poziomu, dopisz do `stage` razem z testem wznowienia w `scripts/save.test.cjs`.

## Praca i narzędzia

### Model gracza nie widzi tego, co człowiek (0.67)
- **Przyczyna:** symulowani gracze pomijali ukrytych wrogów razem z kręgiem ugryzienia Topielca, więc ginęli od niego w ponad
  połowie śmierci w akcie 2 i akt wyglądał na trudniejszy, niż jest.
- **Powtórka (0.69):** tak samo pomijał wszystkie ataki po linii (Skorpion, szarże dzika, elit i bossa, płomień Salamandry). Skorpion był
  głównym zabójcą w akcie 3, a ja szukałem winy w broni Kestry i Ignary.
- **Zasada:** każda zapowiedź z `drawTell` i `drawBossTell` (`game/render.ts`) musi mieć odpowiednik w `dev/players.ts` (`lanes`, `zones`).
  Dodajesz wrogowi atak: dopisz oba. Wyników sprzed i po zmianie wzroku modelu nie porównuj.

### Pełny test mówił „przeszło”, choć run się urwał (0.67)
- **Przyczyna:** po zmianie plików `src` przy działającym Vite serwer podaje moduł w dwóch wersjach, bot nie rozpoznaje ekranu i kończy
  po minucie, a `full.cjs` zwracał kod 0. Teraz run „przerwany” daje kod 1.
- **Zasada:** przed `full.cjs` uruchom serwer od nowa, a w wyniku czytaj pole `result`, nie tylko kod wyjścia.

### Tablica „wg aktu” po cichu objęła akt 4 (0.67)
- **Przyczyna:** `byAct` powtarza ostatni wpis, więc liczby zmierzone dla aktu 3 trafiły do aktu 4, który ma już własny wzrost
  z głębokości. Skarbiec i boss trwały tam po 12-14 min, a typy graczy prawie do aktu 4 nie docierają, więc serie tego nie pokazały.
- **Zasada:** przy zmianie tablicy aktów podaj akt 4 osobno i przed wydaniem przejdź go `full.cjs mode=expedition` wszystkimi bohaterami.

### Kopia gry z dowiązanym `node_modules` nie wczytuje czcionki (0.67)
- **Objaw:** test układu zgłasza dziesiątki wystających napisów, których w grze nie ma.
- **Zasada:** do testu układu używaj kopii z prawdziwym `node_modules`; dowiązanie wystarcza tylko do symulacji walk.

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

### Wniosek z 21 wypraw okazał się odwrotny (0.74.1)
- **Objaw:** na 21 próbach Skarbiec zabijał 9%, a zmiana Polowania „obniżała śmierci o połowę”. Na 126 próbach było to 29% i brak zmiany.
- **Zasada:** różnicę w śmiertelności jednej mapy oceniaj na co najmniej 100 wyprawach na wariant. Żeby trwało to 2-3 min, wymuś rodzaj węzła
  i ucinaj wyprawę zaraz po nim.

### Nowa oprawa zostawiła za cienkie zapowiedzi ataków (0.74.1)
- **Przyczyna:** `Renderer.ellipse` rysował linię pół piksela, a `circle` cały piksel. Na ciemnym tle uchodziło, na jasnym krąg skoku Ropuchy znikał.
- **Zasada:** po zmianie kolorów podłoża obejrzyj zapowiedzi każdego wroga na każdym biomie, nie tylko same modele.

### Pomiar mocy bohatera nie widział zmian (0.75)
- **Objaw:** Takezo z cięciem x1 i x1,6 dawał identyczny wynik, a wcześniej wypadał najsłabiej z siódemki.
- **Przyczyna:** manekiny miały 40 HP i ginęły od jednego ciosu, a po edycji `src` Vite trzymał dwie kopie `balance.ts` i podmiana liczby trafiała w nieużywaną.
- **Zasada:** identyczny wynik dwóch różnych ustawień to błąd pomiaru. Przed podmianą liczb w działającej grze zrestartuj serwer i użyj wrogów, którzy
  przeżywają kilka ciosów.
