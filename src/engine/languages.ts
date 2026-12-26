import { LanguageId } from './types';

export interface VoiceOption {
  /** Edge-TTS voice name */
  id: string;
  label: string;
}

export interface LanguageConfig {
  id: LanguageId;
  label: string;
  /** The language's name as its speakers write it */
  nativeLabel: string;
  /** Must be one of `voices` */
  defaultVoice: string;
  voices: VoiceOption[];
  /** One idea each for the science, finance, and psychology categories, in that order */
  exampleTopics: [science: string, finance: string, psychology: string];
  /** Spoken by the voice Preview button */
  previewText: string;
  /** Tells the AI which language to write in */
  directorInstruction: string;
}

const HINDI_VOICES: VoiceOption[] = [
  { id: 'hi-IN-MadhurNeural', label: 'Madhur — India, male (Hindi)' },
  { id: 'hi-IN-SwaraNeural', label: 'Swara — India, female (Hindi)' },
];

/** Every language the studio can write and narrate. To add one, extend LanguageId and add it here. */
export const LANGUAGES: Record<LanguageId, LanguageConfig> = {
  en: {
    id: 'en',
    label: 'English',
    nativeLabel: 'English',
    defaultVoice: 'en-US-AndrewNeural',
    voices: [
      { id: 'en-US-AndrewNeural', label: 'Andrew — US, warm male' },
      { id: 'en-US-AvaNeural', label: 'Ava — US, expressive female' },
      { id: 'en-US-BrianNeural', label: 'Brian — US, casual male' },
      { id: 'en-GB-RyanNeural', label: 'Ryan — UK, male' },
      { id: 'en-GB-SoniaNeural', label: 'Sonia — UK, female' },
    ],
    exampleTopics: [
      'How submarines navigate without GPS',
      'Why Nvidia became a $3T company',
      'Why traffic jams happen for no reason',
    ],
    previewText: 'Hi! This is how your video will sound with this voice.',
    directorInstruction: 'Write everything the viewer sees or hears in clear, natural English.',
  },
  hinglish: {
    id: 'hinglish',
    label: 'Hinglish',
    nativeLabel: 'Hinglish',
    defaultVoice: 'en-IN-PrabhatNeural',
    voices: [
      { id: 'en-IN-PrabhatNeural', label: 'Prabhat — India, male' },
      { id: 'en-IN-NeerjaNeural', label: 'Neerja — India, female' },
      ...HINDI_VOICES,
    ],
    exampleTopics: [
      'Submarine bina GPS ke rasta kaise dhoondhti hai',
      'Nvidia $3T ki company kaise bani',
      'Bina kisi accident ke traffic jam kyun lagta hai',
    ],
    previewText: 'Namaste! Is voice mein aapka video kuch aisa sunai dega.',
    directorInstruction: `Write in natural Hinglish, the way popular Indian YouTubers talk: conversational Hindi mixed with everyday English words.
Use Roman (Latin) letters only, never Devanagari, and spell each Hindi word the same way every time.
Write "script", chapter titles, DistilledDrop text, and thumbnail text in Hinglish.`,
  },
  hi: {
    id: 'hi',
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
    defaultVoice: 'hi-IN-MadhurNeural',
    voices: HINDI_VOICES,
    exampleTopics: [
      'पनडुब्बियाँ बिना GPS के रास्ता कैसे ढूँढती हैं',
      'Nvidia 3 ट्रिलियन डॉलर की कंपनी कैसे बनी',
      'बिना किसी दुर्घटना के ट्रैफ़िक जाम क्यों लगता है',
    ],
    previewText: 'नमस्ते! इस आवाज़ में आपका वीडियो कुछ ऐसा सुनाई देगा।',
    directorInstruction: `Write in simple, conversational Hindi for a YouTube explainer, in Devanagari script. Avoid heavy Sanskritized words; brand names and common technical terms may stay in English.
Write "script", chapter titles, DistilledDrop text, and thumbnail text in Hindi.
Copy every "atWord" exactly from "script", including all matras and the nukta.`,
  },
  es: {
    id: 'es',
    label: 'Spanish',
    nativeLabel: 'Español',
    defaultVoice: 'es-MX-JorgeNeural',
    voices: [
      { id: 'es-MX-JorgeNeural', label: 'Jorge — Mexico, male' },
      { id: 'es-MX-DaliaNeural', label: 'Dalia — Mexico, female' },
      { id: 'es-ES-AlvaroNeural', label: 'Álvaro — Spain, male' },
      { id: 'es-ES-ElviraNeural', label: 'Elvira — Spain, female' },
    ],
    exampleTopics: [
      'Cómo navegan los submarinos sin GPS',
      'Por qué Nvidia llegó a valer 3 billones de dólares',
      'Por qué ocurren los atascos de tráfico sin ningún accidente',
    ],
    previewText: '¡Hola! Así sonará tu video con esta voz.',
    directorInstruction: `Write in natural, engaging, neutral Latin American / international Spanish for YouTube explainers. Avoid regional slang.
Write "script", chapter titles, DistilledDrop text, and thumbnail text in Spanish.
Copy every "atWord" exactly from the Spanish "script", including accented characters such as á, é, í, ó, ú, and ñ.`,
  },
};

export const DEFAULT_LANGUAGE: LanguageId = 'en';

export function parseLanguage(value: unknown): LanguageId {
  return typeof value === 'string' && Object.hasOwn(LANGUAGES, value)
    ? (value as LanguageId)
    : DEFAULT_LANGUAGE;
}
