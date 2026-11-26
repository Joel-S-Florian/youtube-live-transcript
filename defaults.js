// shared by the content script and the options page
const DEFAULTS = {
  primary: 'original', // 'original' | 'translated': which language goes first
  showSecondary: true, // show the other language underneath
  targetLang: 'es',
  fontSize: 14,
  showTimes: true,
  autoScroll: true,
  highlight: '#ff9900',
  dub: false, // read the primary line aloud with the browser's speech voices
  dubMuteOriginal: true,
  dubRate: 1, // multiplier on top of the automatic fit-to-cue speed
  dubVoice: '', // voice name, '' = automatic
  hidden: false, // panel hidden via the close button / TR (not shown in the options page)
};
