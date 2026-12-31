import { EXPORT_FORMATS, type ExportFormat } from './documents/export';
import { COLOR_MODES, type ColorMode } from './scan/enhance';

/** Defaults for new pages and exports. */
export interface Settings {
  colorMode: ColorMode;
  exportFormat: ExportFormat;
}

const key = (name: keyof Settings) => `scanner:${name}`;

function read<T extends string>(name: keyof Settings, allowed: readonly T[], fallback: T): T {
  try {
    const value = localStorage.getItem(key(name));
    return allowed.find((a) => a === value) ?? fallback;
  } catch {
    return fallback;
  }
}

export function loadSettings(): Settings {
  return {
    colorMode: read('colorMode', COLOR_MODES, 'gray'),
    exportFormat: read('exportFormat', EXPORT_FORMATS, 'pdf'),
  };
}

export function storeSettings(settings: Settings) {
  try {
    localStorage.setItem(key('colorMode'), settings.colorMode);
    localStorage.setItem(key('exportFormat'), settings.exportFormat);
  } catch {
    // Only the preference gets lost
  }
}
