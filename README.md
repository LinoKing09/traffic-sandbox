# 🚦 Ampelmeister

Ein Ampel-Puzzlespiel für Browser, Handy und Tablet: Du siehst Kreuzungen von oben und schaltest die
Ampeln selbst. Lass den Verkehr fließen, ohne dass sich Autos in die Quere kommen.

**Spielen:** https://linoking09.github.io/traffic-sandbox/ (oder `index.html` öffnen – kein Build nötig)

## Spielprinzip

- **Ampel antippen** schaltet sie um: Grün → Gelb → Rot bzw. Rot → Rot-Gelb → Grün (wie in Deutschland).
- Kreuzende Ströme gleichzeitig auf Grün = **Unfall**. Nach 3 Unfällen ist das Level verloren.
- Linksabbieger ohne eigenen Pfeil warten selbstständig auf den Gegenverkehr; mit **Pfeilampel** fahren sie frei.
- Fahrzeuge fahren nicht in die Kreuzung, wenn die Ausfahrt zugestaut ist.
- Bleibt eine Zufahrt zu lange rot, staut es sich bis zum Kartenrand – dann ist das Spiel vorbei.
- Wer zu lange wartet, hupt und ärgert sich (kostet Sterne). **Rettungswagen** dürfen nur kurz warten.
- Busse und LKW sind lang und langsam – sie brauchen mehr Räumzeit.

## Levels

1. Erste Ampel · 2. Einmündung · 3. Hauptstraße · 4. Abbiegespuren (Pfeilampeln) · 5. Grüne Welle ·
6. Blaulicht · 7. Innenstadt (4 Kreuzungen) · 8. Feierabendverkehr – plus **Endlos-Modus** mit Rekord.

Ziel je Level: eine Anzahl Fahrzeuge sicher durchbringen. Sterne für wenige Unfälle und wenig Ärger.
Fortschritt wird im Browser gespeichert.

## Code

- `js/levels.js` – Level-Definitionen (Knoten, Straßen, Spuren mit Richtungen, Verkehrsmengen)
- `js/world.js` – Geometrie: Fahrstreifen, Kreuzungsflächen, Abbiegewege, Signalgruppen
- `js/sim.js` – Fahrzeuge (Intelligent Driver Model), Ampelphasen, Vorrang, Unfälle, Rückstau
- `js/draw.js` – vorgerenderter Hintergrund (Asphalt, Markierungen, Häuser, Bäume) und Fahrzeuge
- `js/game.js` – Menüs, Bedienung, Spielablauf
