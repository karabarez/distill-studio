import { StylePackId } from './types';

export interface StylePack {
  id: StylePackId;
  name: string;
  inspiration: string;
  isLight: boolean;
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  accentSecondary: string;
  danger: string;
  success: string;
  highlightBg: string;
  gridColor: string;
  gridMode: 'paper' | 'dots' | 'map' | 'scan';
  displayFont: string;
  monoFont: string;
}

export const STYLE_PACKS: Record<StylePackId, StylePack> = {
  'editorial-paper': {
    id: 'editorial-paper',
    name: 'Editorial Paper',
    inspiration: 'Vox / Johnny Harris',
    isLight: true,
    bg: '#F4F0E6',
    surface: '#FFFFFF',
    surfaceAlt: '#EAE4D5',
    border: '#D5CCB8',
    text: '#16181D',
    muted: '#5C616E',
    accent: '#E09F1F',
    accentSecondary: '#1D6FA5',
    danger: '#D93848',
    success: '#178A5B',
    highlightBg: 'rgba(250, 204, 21, 0.52)',
    gridColor: 'rgba(22, 24, 29, 0.08)',
    gridMode: 'paper',
    displayFont: '"Plus Jakarta Sans", "Noto Sans Devanagari", "Inter", system-ui, sans-serif',
    monoFont: '"JetBrains Mono", "Noto Sans Devanagari", ui-monospace, monospace',
  },
  'documentary-slate': {
    id: 'documentary-slate',
    name: 'Documentary Slate',
    inspiration: 'PolyMatter / ColdFusion',
    isLight: false,
    bg: '#11161F',
    surface: '#19212E',
    surfaceAlt: '#212B3B',
    border: '#2E3B50',
    text: '#F2F5FA',
    muted: '#8B9BB4',
    accent: '#EAB308',
    accentSecondary: '#38BDF8',
    danger: '#EF4444',
    success: '#22C55E',
    highlightBg: 'rgba(234, 179, 8, 0.34)',
    gridColor: 'rgba(148, 163, 184, 0.12)',
    gridMode: 'map',
    displayFont: '"Plus Jakarta Sans", "Noto Sans Devanagari", "Inter", system-ui, sans-serif',
    monoFont: '"JetBrains Mono", "Noto Sans Devanagari", ui-monospace, monospace',
  },
  'luminous-dark': {
    id: 'luminous-dark',
    name: 'Luminous Dark',
    inspiration: 'Kurzgesagt / Distilled',
    isLight: false,
    bg: '#0E1117',
    surface: '#161B22',
    surfaceAlt: '#1E2633',
    border: '#273244',
    text: '#F6F4EE',
    muted: '#7B8CA6',
    accent: '#F5A623',
    accentSecondary: '#38BDF8',
    danger: '#F43F5E',
    success: '#10B981',
    highlightBg: 'rgba(245, 166, 35, 0.34)',
    gridColor: 'rgba(100, 116, 139, 0.22)',
    gridMode: 'dots',
    displayFont: '"Plus Jakarta Sans", "Noto Sans Devanagari", "Inter", system-ui, sans-serif',
    monoFont: '"JetBrains Mono", "Noto Sans Devanagari", ui-monospace, monospace',
  },
  'fast-tech': {
    id: 'fast-tech',
    name: 'Fast Tech IDE',
    inspiration: 'Fireship / ByteByteGo',
    isLight: false,
    bg: '#090D16',
    surface: '#111827',
    surfaceAlt: '#1A2438',
    border: '#25334F',
    text: '#F8FAFC',
    muted: '#7E90B0',
    accent: '#22D3EE',
    accentSecondary: '#A855F7',
    danger: '#FB7185',
    success: '#34D399',
    highlightBg: 'rgba(34, 211, 238, 0.26)',
    gridColor: 'rgba(34, 211, 238, 0.09)',
    gridMode: 'scan',
    displayFont: '"Plus Jakarta Sans", "Noto Sans Devanagari", "Inter", system-ui, sans-serif',
    monoFont: '"JetBrains Mono", "Noto Sans Devanagari", ui-monospace, monospace',
  },
};
