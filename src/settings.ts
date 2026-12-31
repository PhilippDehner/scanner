import { EXPORT_FORMATS, type ExportFormat } from './documents/export';
import { COLOR_MODES, type ColorMode } from './scan/enhance';

export const SWITCH = ['off', 'on'] as const;
export type Switch = (typeof SWITCH)[number];

export interface Settings {
  /** Default for new documents. */
  colorMode: ColorMode;
  exportFormat: ExportFormat;
  /** Offers a view of the detected lines for finished pages. */
  linesButton: Switch;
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
    linesButton: read('linesButton', SWITCH, 'off'),
  };
}

export function storeSettings(settings: Settings) {
  try {
    localStorage.setItem(key('colorMode'), settings.colorMode);
    localStorage.setItem(key('exportFormat'), settings.exportFormat);
    localStorage.setItem(key('linesButton'), settings.linesButton);
  } catch {
    // Only the preference gets lost
  }
}
