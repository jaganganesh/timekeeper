export const CHANNEL_CONFIG = Object.freeze({
  name: 'BreatheAndCount',
  handle: '@BreatheAndCount',
  youtubeUrl: 'https://www.youtube.com/@BreatheAndCount',
  repoUrl: 'https://github.com/jaganganesh/timekeeper',
  sponsorsUrl: 'https://github.com/sponsors/jaganganesh',
});

export const BREATH_PATTERNS = Object.freeze({
  coherent: Object.freeze({
    id: 'coherent',
    label: 'Coherent Breathing (4-4)',
    inhaleSeconds: 4,
    holdInSeconds: 0,
    exhaleSeconds: 4,
    holdOutSeconds: 0,
    description: '4s Inhale • 4s Exhale smooth gradient pulse',
  }),
  box: Object.freeze({
    id: 'box',
    label: 'Box Breathing (4-4-4-4)',
    inhaleSeconds: 4,
    holdInSeconds: 4,
    exhaleSeconds: 4,
    holdOutSeconds: 4,
    description: '4s Inhale • 4s Hold • 4s Exhale • 4s Hold',
  }),
  relax: Object.freeze({
    id: 'relax',
    label: '4-7-8 Relaxation Breathing',
    inhaleSeconds: 4,
    holdInSeconds: 7,
    exhaleSeconds: 8,
    holdOutSeconds: 0,
    description: '4s Inhale • 7s Hold • 8s Exhale',
  }),
  resonant: Object.freeze({
    id: 'resonant',
    label: 'Resonant Breathing (5.5-5.5)',
    inhaleSeconds: 5.5,
    holdInSeconds: 0,
    exhaleSeconds: 5.5,
    holdOutSeconds: 0,
    description: '5.5s Inhale • 5.5s Exhale calm autonomic cadence',
  }),
});

export const AUDIO_PROFILES = Object.freeze({
  brown: Object.freeze({
    id: 'brown',
    label: 'Deep Brown Noise',
    shortLabel: 'Brown Noise',
    seoTag: 'brown noise',
    description: 'Warm, low-frequency brown noise tuned for deep focus and ADHD study sessions',
  }),
  white: Object.freeze({
    id: 'white',
    label: 'Soft White Noise',
    shortLabel: 'White Noise',
    seoTag: 'white noise',
    description: 'Balanced white noise with gentle high-frequency roll-off to mask distractions',
  }),
  pink: Object.freeze({
    id: 'pink',
    label: 'Balanced Pink Noise',
    shortLabel: 'Pink Noise',
    seoTag: 'pink noise',
    description: 'Natural 1/f pink noise similar to steady rainfall for calm concentration',
  }),
  black: Object.freeze({
    id: 'black',
    label: 'Deep Black Noise (65 Hz Low-Pass)',
    shortLabel: 'Black Noise',
    seoTag: 'black noise',
    description:
      'Near-silent sub-bass hum (65 Hz low-pass) ideal for dark-screen sleep & night work',
  }),
  ambient: Object.freeze({
    id: 'ambient',
    label: 'Soft Ambient Drone Pad',
    shortLabel: 'Ambient Drone',
    seoTag: 'ambient sound',
    description: 'Slowly evolving warm harmonic pad synthesized for meditation and breathwork',
  }),
  silent: Object.freeze({
    id: 'silent',
    label: 'Silent (Visual Only)',
    shortLabel: 'No Audio',
    seoTag: 'no music',
    description: 'Pure silent visual countdown for classrooms, reading, or custom playlists',
  }),
});

export const USE_CASE_PRESETS = Object.freeze({
  focus: Object.freeze({
    id: 'focus',
    label: 'Deep Work & Studying',
    hook: 'Lock in with zero visual clutter',
    pinnedPrompt:
      'What are you working on during this session? Drop your goal below before hitting play—and come back when the chime rings to check it off.',
  }),
  breathwork: Object.freeze({
    id: 'breathwork',
    label: 'Visual Breathwork & Calm',
    hook: 'Follow the slow gradient pulse to steady your breathing',
    pinnedPrompt:
      'How did your nervous system feel before vs. after this session? Share your favorite breathing rhythm below.',
  }),
  sleep: Object.freeze({
    id: 'sleep',
    label: 'Dark-Screen Sleep & Wind-Down',
    hook: 'Low-glare midnight tones designed to help you drift off naturally',
    pinnedPrompt:
      'What time is it where you are winding down tonight? Drop a comment if you want a longer dark-screen duration next.',
  }),
  pomodoro: Object.freeze({
    id: 'pomodoro',
    label: 'Pomodoro Study Block',
    hook: 'Stay on track with a clean, distraction-free sprint timer',
    pinnedPrompt:
      'Which Pomodoro round are you on right now? Log your round number below to stay accountable.',
  }),
});

export const DEFAULT_CONFIG = Object.freeze({
  video: Object.freeze({
    width: 1920,
    height: 1080,
    fps: 30,
    videoCodec: 'libx264',
    audioCodec: 'aac',
    audioBitrate: '192k',
    sampleRate: 48000,
    pixelFormat: 'yuv420p',
    preset: 'veryfast',
    crf: 20,
  }),
  timer: Object.freeze({
    hours: 0,
    minutes: 25,
    colorStart: '#0B111E',
    colorEnd: '#1E3A5F',
    textColor: '#F8FAFC',
    fontFamily: 'Plus Jakarta Sans',
    fontWeight: 600,
    fontSize: 168,
    breathPattern: 'coherent',
    audioProfile: 'brown',
    useCase: 'focus',
    showBreathCue: true,
    includeEndChime: true,
  }),
  paths: Object.freeze({
    fontsDir: 'resources/fonts',
    audioDir: 'resources/audio',
    outputDir: 'resources/output',
  }),
});
