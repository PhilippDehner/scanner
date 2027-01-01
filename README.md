# Scanner

PWA zum Abfotografieren von Buchseiten und Einzelblättern, vor allem Noten, aber auch Text. Die App erkennt Seiten automatisch, entzerrt sie (auch gewölbte Buchseiten) und macht den Hintergrund weiß. Ohne Werbung, ohne Konto, ohne Server: Die gesamte Verarbeitung läuft auf dem Gerät.

## Funktionen

### Aufnahme
- Live-Kamerabild mit eingeblendetem Rahmen um die erkannte Seite
- Auslösen wählbar:
  - manuell per Button
  - automatisch, sobald eine Seite erkannt ist und das Bild ruhig ist
- Mehrere Seiten nacheinander in dasselbe Dokument aufnehmen
- Vorhandene Bilder auswählen, auch mehrere auf einmal; sie werden nacheinander geprüft
- Höchste vom Browser verfügbare Auflösung nutzen

### Verarbeitung
Reihenfolge:

1. **Seite erkennen:** Ränder und Ecken finden
2. **Doppelseite teilen:** Aufgeschlagenes Buch am Falz automatisch in zwei Seiten trennen
3. **Perspektive korrigieren:** Seite gerade ziehen und zuschneiden
4. **Wölbung herausrechnen:** Krümmung anhand der Notenlinien oder Textzeilen messen und ausgleichen
5. **Kontrast:** Schatten und ungleichmäßiges Licht entfernen, Hintergrund wirklich weiß

Die Wölbungskorrektur muss ohne Hilfsmittel wie eine Glasplatte auskommen. Findet die App keine verlässlichen Linien, wird nur die Perspektive korrigiert, statt das Bild falsch zu verzerren.

### Farbmodus
Wählbar: Schwarz-Weiß, Graustufen oder Farbe. In allen Modi wird der Hintergrund aufgehellt.

### Nachbearbeitung
- Ecken von Hand und Linien parallel verschieben, mit Lupe für die Stelle unter dem Finger
- Entzerrte Seite rechtwinklig zuschneiden
- Seite drehen (90°-Schritte)
- Seiten umsortieren, löschen und einzeln neu aufnehmen
- Originalfoto bleibt erhalten, damit Ecken, Zuschnitt und Farbmodus nachträglich änderbar sind

### Dokumente
- Startseite mit Liste aller gespeicherten Dokumente
- Jedes Dokument hat einen Namen; Vorschlag mit Datum und Uhrzeit, änderbar
- Dokumente öffnen, umbenennen und löschen, Löschen mit Rückfrage

### Export
- Format wählbar: ein Bild pro Seite oder alle Seiten als ein PDF
- Weitergabe über das Teilen-Menü von Android oder als Download
- Dateiname entspricht dem Dokumentnamen

### Speicherung
- Dokumente liegen lokal in der App
- Der Browser kann diesen Speicher löschen. Die App fragt deshalb dauerhaften Speicher an und bietet den Export immer gut erreichbar an.

## Nicht enthalten
- Texterkennung (OCR), vorerst
- Konto, Cloud, Werbung

## Technik
- React mit TypeScript, Aufbau wie Harmonio
- Oberfläche Deutsch, Code (Bezeichner, Kommentare) Englisch
- Installierbar auf Android, offline nutzbar
- OpenCV.js für die Bildverarbeitung, lokal ausgeliefert und in einem Web Worker, damit die Oberfläche flüssig bleibt
- IndexedDB für Bilder und Dokumente (Local Storage ist dafür zu klein)
- PDF-Erzeugung im Browser
- Folgt dem Dark Mode des Handys
- Automatische Updates, danach Release Notes; in den Einstellungen erneut aufrufbar
- Versionsnummer in den Einstellungen
- Changelog und automatisierte Tests
- Hosting auf GitHub Pages (HTTPS ist für den Kamerazugriff nötig)

## Einstellungen
- Standard für Auslösen, Farbmodus und Exportformat
- Button zum Anzeigen der erkannten Linien (Standard: aus)
- Versionsnummer und Release Notes

## Stand

Etappen 1 bis 3 sind umgesetzt: Seiten mit der Kamera aufnehmen, automatisch erkennen, entzerren (auch gewölbt), Hintergrund weiß machen, in Dokumenten verwalten und als JPG oder PDF teilen oder speichern.

Noch offen: automatisches Auslösen und Doppelseiten teilen. Bis dahin die Ecken auf eine der beiden Seiten ziehen.

### Entwicklung

```bash
npm install
npm run dev        # App lokal starten
npm test           # Tests mit künstlich erzeugten Notenseiten
npm run evaluate   # eigene Fotos im Ordner photos/ auswerten
```

`photos/` wird nicht eingecheckt (Urheberrecht). Der Aufbau der nötigen `pages.json` steht in `scripts/evaluate.ts`, die Ergebnisse liegen danach in `photos/out/`.

### So funktioniert die Entzerrung

1. Notenlinien, Taktstriche und Textzeilen im Foto finden (`src/dewarp/traces.ts`)
2. Ein räumliches Modell der gebogenen Seite daran anpassen (`src/dewarp/model.ts`): Die Seite ist waagerecht gewölbt, senkrechte Linien bleiben gerade.
3. Die Seite abrollen. Das gleicht auch die Stauchung der Noten am Falz aus.

Passen die Linien nicht zum Modell, wird nur die Perspektive korrigiert.

Grenze: In leeren Rändern ohne Linien wird die Wölbung nur geschätzt.

## Umsetzung in Etappen

1. **Entzerrung als Prototyp** (umgesetzt)**:** Wölbungskorrektur an echten Fotos testen, bevor die App darum gebaut wird. Das ist das größte technische Risiko.
2. **Grundgerüst** (umgesetzt)**:** PWA, Kamera, manuelles Auslösen, Seitenerkennung, Perspektive, Kontrast
3. **Dokumente und Export** (umgesetzt)**:** Speicherung, Liste, Nachbearbeitung, Bilder und PDF
4. **Bücher:** Doppelseiten teilen (Wölbungskorrektur ist seit Etappe 2 eingebaut)
5. **Automatisches Auslösen** und Feinschliff

## Testfälle
Mit echten Fotos prüfen:

- flaches Notenblatt
- gewölbte Buchseite mit Noten
- gewölbte Buchseite mit Text
- Doppelseite
- Noten mit Liedtext
- Schatten und schwaches Licht
- vergilbtes Papier
- farbige Markierungen

Abnahmekriterien:

- Notenlinien sind durchgehend und annähernd gerade
- Hintergrund ist weiß, ohne Schattenreste
- Feine Details (Punkte, Bögen, Hilfslinien) bleiben erhalten
