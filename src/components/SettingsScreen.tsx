import { useEffect, useState } from 'react';
import { EXPORT_FORMATS, FORMAT_NAMES } from '../documents/export';
import { COLOR_MODES } from '../scan/enhance';
import { SWITCH, type Settings } from '../settings';
import Choice from './Choice';
import { VersionButton } from './ReleaseNotes';
import { MODE_NAMES } from './ResultScreen';

interface Props {
  settings: Settings;
  onChange: (settings: Settings) => void;
  onClose: () => void;
}

export default function SettingsScreen({ settings, onChange, onClose }: Props) {
  const [persisted, setPersisted] = useState<boolean | null>(null);
  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted, () => {});
  }, []);

  return (
    <main className="screen">
      <header className="bar">
        <h1>Einstellungen</h1>
        <button onClick={onClose}>Zurück</button>
      </header>
      <div className="scroll settings">
        <h2>Farbmodus für neue Dokumente</h2>
        <Choice
          label="Farbmodus"
          options={COLOR_MODES}
          names={MODE_NAMES}
          value={settings.colorMode}
          onChange={(colorMode) => onChange({ ...settings, colorMode })}
        />
        <h2>Exportformat</h2>
        <Choice
          label="Exportformat"
          options={EXPORT_FORMATS}
          names={FORMAT_NAMES}
          value={settings.exportFormat}
          onChange={(exportFormat) => onChange({ ...settings, exportFormat })}
        />
        <h2>Button „Erkannte Linien“ bei der fertigen Seite</h2>
        <Choice
          label="Button „Erkannte Linien“"
          options={SWITCH}
          names={{ off: 'Aus', on: 'Ein' }}
          value={settings.linesButton}
          onChange={(linesButton) => onChange({ ...settings, linesButton })}
        />
        <h2>Speicher</h2>
        <p>
          Die Dokumente liegen nur auf diesem Gerät.{' '}
          {persisted
            ? 'Der Browser hat dauerhaften Speicher zugesagt.'
            : 'Der Browser kann sie bei Platzmangel löschen. Exportiere wichtige Dokumente.'}
        </p>
        <VersionButton />
      </div>
    </main>
  );
}
