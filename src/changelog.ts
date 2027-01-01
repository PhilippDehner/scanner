/**
 * User-facing release notes (German, shown in the app). Newest version first.
 * Lists new features only (no fixes or small adjustments). Add an entry when a
 * release brings new features; releases without new features get no entry.
 */
export interface ChangelogEntry {
  version: string;
  /** ISO date. */
  date: string;
  changes: string[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '0.8.0',
    date: '2027-01-01',
    changes: ['Mehrere Bilder auf einmal auswählen, auf der Startseite oder in der Kamera, und nacheinander prüfen.'],
  },
  {
    version: '0.7.0',
    date: '2027-01-01',
    changes: [
      'Zurück-Button oben links auf jeder Seite der App.',
      'Die Kamera zeigt an, ob eine Seite erkannt wurde und welche Seite des Dokuments du aufnimmst.',
      'Ecken und Linien lassen sich leichter greifen.',
      'Rückfrage, bevor Änderungen an einer gespeicherten Seite verloren gehen.',
    ],
  },
  {
    version: '0.6.0',
    date: '2026-12-31',
    changes: [
      'Fertige Seite rechtwinklig zuschneiden. Der Zuschnitt lässt sich später ändern oder aufheben.',
      'Beim Festlegen der Ecken lassen sich auch ganze Linien parallel verschieben.',
      'Beim Verschieben von Ecken und Rändern zeigt eine Lupe die Stelle unter dem Finger.',
      'Erkannte Noten- und Textlinien im Foto anzeigen. Den Button dafür schaltest du in den Einstellungen ein.',
    ],
  },
  {
    version: '0.5.0',
    date: '2026-12-31',
    changes: [
      'Mehrere Seiten in einem Dokument aufnehmen. Alle Dokumente bleiben auf dem Gerät gespeichert.',
      'Seiten umsortieren, löschen, neu aufnehmen oder Ecken und Farbmodus nachträglich ändern.',
      'Dokumente umbenennen, teilen oder speichern: als ein PDF oder als ein JPG pro Seite.',
      'Einstellungen für Farbmodus und Exportformat. Dort steht jetzt auch die Versionsnummer.',
    ],
  },
  {
    version: '0.4.0',
    date: '2026-12-31',
    changes: [
      'Fertige Seite wahlweise als JPG oder PDF speichern.',
      'Die Zurück-Taste führt zum vorherigen Schritt, statt die App zu schließen.',
    ],
  },
  {
    version: '0.3.0',
    date: '2026-12-31',
    changes: ['Neuigkeiten erscheinen beim ersten Öffnen einer neuen Version. Ein Tipp auf die Versionsnummer zeigt sie erneut.'],
  },
  {
    version: '0.2.0',
    date: '2026-12-30',
    changes: [
      'Seiten direkt mit der Kamera aufnehmen: Ein Rahmen zeigt, welche Seite erkannt wurde.',
      'Ecken prüfen, verschieben und das Foto drehen.',
      'Gewölbte Buchseiten werden anhand der Notenlinien und Textzeilen geglättet.',
      'Weißer Hintergrund ohne Schatten, wahlweise in Schwarz-Weiß, Graustufen oder Farbe.',
      'Fertige Seite als Bild speichern.',
      'Die App lässt sich installieren und funktioniert ohne Internet.',
    ],
  },
  {
    version: '0.1.0',
    date: '2026-12-30',
    changes: ['Erste Testversion der Entzerrung für gewölbte Buchseiten.'],
  },
];

/** After a longer break only the latest releases are shown. */
export const MAX_SHOWN_RELEASES = 3;

/** Positive if a is newer than b. */
export function compareVersions(a: string, b: string): number {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** Entries newer than the given version; without a version the latest ones. */
export function changesSince(version: string | null, entries = CHANGELOG): ChangelogEntry[] {
  return entries.filter((e) => version === null || compareVersions(e.version, version) > 0).slice(0, MAX_SHOWN_RELEASES);
}
