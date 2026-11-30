export type ThemePreset = 'evergreen' | 'ocean' | 'graphite';
export type ThemeMode = 'dark' | 'light' | 'system';

const PRESET_KEY = 'tradeai_theme_preset';
const MODE_KEY = 'tradeai_theme_mode';
const CUSTOM_ACCENT_KEY = 'tradeai_theme_custom_accent';

const HEX = /^#[0-9A-Fa-f]{6}$/;

type PresetTokens = {
  mint: string;
  mintDim: string;
  canvas: string;
  surface: string;
  surfaceRaised: string;
  line: string;
  text: string;
  muted: string;
  quiet: string;
  red: string;
};

const darkPresets: Record<ThemePreset, PresetTokens> = {
  evergreen: {
    mint: '#78d7ae',
    mintDim: '#263d33',
    canvas: '#101413',
    surface: '#151a18',
    surfaceRaised: '#1b211e',
    line: '#29312d',
    text: '#e8eee9',
    muted: '#88948d',
    quiet: '#5e6a63',
    red: '#df8375',
  },
  ocean: {
    mint: '#70c8d8',
    mintDim: '#1e3a42',
    canvas: '#101719',
    surface: '#162125',
    surfaceRaised: '#1c2a2f',
    line: '#2b3a40',
    text: '#e8f0f2',
    muted: '#91a5aa',
    quiet: '#6c8288',
    red: '#df8375',
  },
  graphite: {
    mint: '#d3bd85',
    mintDim: '#3a3428',
    canvas: '#141414',
    surface: '#1c1c1c',
    surfaceRaised: '#242424',
    line: '#363636',
    text: '#f0f0f0',
    muted: '#a0a0a0',
    quiet: '#777777',
    red: '#df8375',
  },
};

const lightPresets: Record<ThemePreset, PresetTokens> = {
  evergreen: {
    mint: '#2d9b6e',
    mintDim: '#dff5ea',
    canvas: '#eff3f0',
    surface: '#ffffff',
    surfaceRaised: '#f6f9f7',
    line: '#d4ddd7',
    text: '#121a16',
    muted: '#3f4a44',
    quiet: '#56625c',
    red: '#c45f4f',
  },
  ocean: {
    mint: '#1f8fa3',
    mintDim: '#daf2f6',
    canvas: '#eef4f5',
    surface: '#ffffff',
    surfaceRaised: '#f4fafb',
    line: '#cddde0',
    text: '#121d20',
    muted: '#5a7178',
    quiet: '#7a9299',
    red: '#c45f4f',
  },
  graphite: {
    mint: '#9a7d3c',
    mintDim: '#f5eeda',
    canvas: '#f2f2f2',
    surface: '#ffffff',
    surfaceRaised: '#fafafa',
    line: '#d8d8d8',
    text: '#1a1a1a',
    muted: '#666666',
    quiet: '#888888',
    red: '#c45f4f',
  },
};

export type ThemeSettings = {
  preset: ThemePreset;
  mode: ThemeMode;
  customAccent: string | null;
};

export function readThemeSettings(): ThemeSettings {
  if (typeof window === 'undefined') {
    return { preset: 'evergreen', mode: 'dark', customAccent: null };
  }
  try {
    const preset = window.localStorage.getItem(PRESET_KEY);
    const mode = window.localStorage.getItem(MODE_KEY);
    const customAccent = window.localStorage.getItem(CUSTOM_ACCENT_KEY);
    return {
      preset: preset === 'ocean' || preset === 'graphite' ? preset : 'evergreen',
      mode: mode === 'light' || mode === 'system' ? mode : 'dark',
      customAccent: customAccent && HEX.test(customAccent) ? customAccent : null,
    };
  } catch {
    return { preset: 'evergreen', mode: 'dark', customAccent: null };
  }
}

export function persistThemeSettings(settings: ThemeSettings): void {
  try {
    window.localStorage.setItem(PRESET_KEY, settings.preset);
    window.localStorage.setItem(MODE_KEY, settings.mode);
    if (settings.customAccent && HEX.test(settings.customAccent)) {
      window.localStorage.setItem(CUSTOM_ACCENT_KEY, settings.customAccent);
    } else {
      window.localStorage.removeItem(CUSTOM_ACCENT_KEY);
    }
  } catch {
    /* ignore */
  }
}

function resolveAppearance(mode: ThemeMode): 'dark' | 'light' {
  if (mode === 'system' && typeof window !== 'undefined') {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return mode === 'light' ? 'light' : 'dark';
}

function tokensFor(settings: ThemeSettings): PresetTokens {
  const appearance = resolveAppearance(settings.mode);
  const base = (appearance === 'light' ? lightPresets : darkPresets)[settings.preset];
  if (!settings.customAccent) return base;
  const mintDim =
    appearance === 'light' ? `${settings.customAccent}33` : `${settings.customAccent}40`;
  return { ...base, mint: settings.customAccent, mintDim };
}

function colorMix(a: string, b: string, amount: number): string {
  return `color-mix(in srgb, ${a} ${Math.round(amount * 100)}%, ${b})`;
}

export function applyThemeToDocument(settings: ThemeSettings): 'dark' | 'light' {
  const appearance = resolveAppearance(settings.mode);
  const tokens = tokensFor(settings);
  const root = document.documentElement;
  root.dataset.theme = appearance;
  root.dataset.preset = settings.preset;
  root.style.colorScheme = appearance;
  root.style.setProperty('--canvas', tokens.canvas);
  root.style.setProperty('--surface', tokens.surface);
  root.style.setProperty('--surface-raised', tokens.surfaceRaised);
  root.style.setProperty('--line', tokens.line);
  root.style.setProperty('--line-soft', tokens.line);
  root.style.setProperty('--text', tokens.text);
  root.style.setProperty('--muted', tokens.muted);
  root.style.setProperty('--quiet', tokens.quiet);
  root.style.setProperty('--mint', tokens.mint);
  root.style.setProperty('--mint-dim', tokens.mintDim);
  root.style.setProperty('--gold', tokens.mint);
  root.style.setProperty('--gold-dim', tokens.mintDim);
  root.style.setProperty('--red', tokens.red);
  const surfaceHover =
    appearance === 'light'
      ? colorMix(tokens.line, tokens.surfaceRaised, 0.55)
      : '#222a26';
  root.style.setProperty('--surface-hover', surfaceHover);
  root.style.setProperty('--surface-2', tokens.surfaceRaised);
  root.style.setProperty('--chrome', tokens.surface);
  root.style.setProperty('--chrome-raised', tokens.surfaceRaised);
  root.style.setProperty('--field-bg', tokens.surfaceRaised);
  root.style.setProperty('--field-border', tokens.line);
  root.style.setProperty('--field-text', tokens.text);
  root.style.setProperty('--nav-fg', tokens.muted);
  root.style.setProperty('--nav-active-bg', tokens.mintDim);
  root.style.setProperty('--heading-fg', tokens.text);
  root.style.setProperty(
    '--text-heading',
    appearance === 'light' ? '#0f1613' : '#d7dfd9',
  );
  root.style.setProperty(
    '--text-strong',
    appearance === 'light' ? '#0a0f0d' : '#e8efea',
  );
  root.style.setProperty('--tv-bg', tokens.canvas);
  root.style.setProperty('--tv-pane', appearance === 'light' ? tokens.canvas : '#0d1110');
  root.style.setProperty('--tv-toolbar', tokens.surfaceRaised);
  root.style.setProperty('--tv-border', tokens.line);
  root.style.setProperty('--tv-grid', tokens.line);
  root.style.setProperty('--tv-text', tokens.text);
  root.style.setProperty('--tv-text-muted', tokens.muted);
  root.style.setProperty('--tv-quiet', tokens.quiet);
  root.style.setProperty('--tv-hover', surfaceHover);
  root.style.setProperty('--tv-active-bg', tokens.mintDim);
  root.style.setProperty('--tv-active-ring', appearance === 'light' ? tokens.mint : '#3d6b52');
  root.style.setProperty('--tv-accent-fg', appearance === 'light' ? tokens.text : '#122019');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', tokens.canvas);
  return appearance;
}