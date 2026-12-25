import { save } from './core.js';
// English, Turkish
const T = {
  race: ['RACE!', 'YARIŞ!'], d0: ['EASY', 'KOLAY'], d1: ['MEDIUM', 'ORTA'], d2: ['HARD', 'ZOR'], b0: ['SPEED', 'HIZ'], b1: ['TURNING', 'DÖNÜŞ'], b2: ['WARMTH', 'SICAKLIK'],
  rocket: ['ROCKET TOBOGGAN', 'ROKET KIZAK'], bob: ['BOBSLED', 'BOBSLED'], yacht: ['ICE YACHT', 'BUZ YATI'], cat: ['SNOWCAT', 'KAR TRAKTÖRÜ'], horn: ['HORNSLED', 'GEYİK KIZAK'], fluff: ['FLUFFSLED', 'PONPON'],
  throw: ['THROW', 'FIRLAT'], boost: ['BOOST', 'TURBO'], gift: ['GIFT', 'HEDİYE'], heat: ['HEAT', 'ISI'], frost: ['FROST', 'DONMA'], snow: ['SNOW', 'KAR'], drift: ['DRIFT', 'DRİFT'],
  go: ['GO!', 'BAS!'], hot: ['OVERHEATED', 'MOTOR ISINDI'], lap: ['LAP {0}', 'TUR {0}'], last: ['LAST LAP!', 'SON TUR!'], rocketS: ['ROCKET START!', 'ROKET KALKIŞ!'], ko: ['{0} IS FROZEN', '{0} DONDU'], dizzy: ['BLIZZARD', 'TİPİ'],
  triple: ['TRIPLE SNOWBALL', 'ÜÇLÜ KARTOPU'], candy: ['CANDY TURBO', 'ŞEKER TURBO'], cocoa: ['COCOA SHIELD', 'KAKAO KALKANI'], pile: ['SNOW PILE', 'KAR YIĞINI'], wave: ['FROST WAVE', 'BUZ DALGASI'],
  hammer: ['ICICLE HAMMER', 'BUZ ÇEKİCİ'], ball: ['GIANT SNOWBALL', 'DEV KARTOPU'], twister: ['TWISTER', 'HORTUM'], wind: ['SNOW CANNONS', 'KAR TOPLARI'], mine: ['ICE MINES', 'BUZ MAYINI'], snowman: ['SNOWMAN', 'KARDAN ADAM'], gap: ['JUMP', 'ATLAYIŞ'],
  cL: ['LEFT', 'SOLA'], cR: ['RIGHT', 'SAĞA'], cGo: ['HOLD ON', 'SIKI TUTUN'], cOk: ['CLEAR', 'YOL AÇIK'], cHit: ['HIT IT', 'VUR ONU'],
  hSteer: ['SLIDE TO STEER', 'KAYDIR, YÖN VER'], hSteerK: ['A  D   STEER', 'A  D   YÖN VER'], hGasK: ['HOLD W   GAS', 'W BASILI TUT   GAZ'], hDrift: ['SLIDE FAR, HOLD, LET GO', 'SONUNA KAYDIR, TUT, BIRAK'], hDriftK: ['HOLD Q OR E IN BENDS, LET GO', 'VİRAJDA Q YA DA E TUT, BIRAK'],
  hFire: ['HOLD TO THROW', 'BASILI TUT, FIRLAT'], hFireK: ['HOLD SPACE   THROW', 'BOŞLUK TUŞUNU TUT   FIRLAT'], hBoost: ['HOLD BOOST', 'TURBOYA BASILI TUT'], hBoostK: ['HOLD SHIFT   BOOST', 'SHIFT BASILI TUT   TURBO'], hGift: ['TAP YOUR GIFT', 'HEDİYENE DOKUN'], hGiftK: ['F   USE GIFT', 'F   HEDİYEYİ KULLAN'],
  hGo: ['TAP BOOST JUST BEFORE GO', 'BAS DEMEDEN HEMEN ÖNCE TURBO'], hGoK: ['PRESS W JUST BEFORE GO', 'BAS DEMEDEN HEMEN ÖNCE W'],
  win: ['YOU WIN!', 'KAZANDIN!'], place: ['{0} PLACE', '{0} OLDUN'], best: ['NEW BEST', 'YENİ REKOR'], again: ['RACE AGAIN', 'YİNE YARIŞ'], menu: ['SLEDS', 'KIZAKLAR'], time: ['TIME', 'SÜRE'], bl: ['BEST LAP', 'EN İYİ TUR'], hits: ['HITS', 'İSABET'], laps: ['LAPS', 'TURLAR'],
  paused: ['PAUSED', 'DURAKLADI'], resume: ['RESUME', 'DEVAM'], restart: ['RESTART', 'BAŞTAN'], auto: ['AUTO GAS', 'OTO GAZ'], on: ['ON', 'AÇIK'], off: ['OFF', 'KAPALI'],
  kGas: ['GAS', 'GAZ'], kSteer: ['STEER', 'YÖN'], kBrake: ['BRAKE', 'FREN'], kDrift: ['DRIFT', 'DRİFT'], kPause: ['PAUSE', 'DURAKLAT'], kSpace: ['SPACE', 'BOŞLUK'], sound: ['Sound', 'Ses'], music: ['Music', 'Müzik'], full: ['Fullscreen', 'Tam ekran'], pause: ['Pause', 'Duraklat'],
  noGl: ['This game needs WebGL 2. Please update your browser or turn on hardware acceleration.', 'Bu oyun WebGL 2 ister. Tarayıcını güncelle ya da donanım hızlandırmayı aç.'],
};
export const tr = () => save.lang === 'tr';
export const t = (k, a) => { const q = T[k]; return q ? q[tr() ? 1 : 0].replace('{0}', a) : k; };
export const ord = n => (tr() ? n + '.' : n + (['ST', 'ND', 'RD'][n - 1] || 'TH'));
export const clock = s => { const c = Math.round(s * 100), m = Math.floor(c / 6000), r = (c - m * 6000) / 100; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(2).replace('.', tr() ? ',' : '.'); };
const W = { splat: ['SPLAT!', 'ŞLAP!'], puff: ['POF!', 'PUF!'], frozen: ['FROZEN!', 'DONDU!'], me: ['FROZEN!', 'DONDUN!'], thaw: ['CRACK!', 'ÇATIR!'], bonk: ['BONK!', 'DANK!'], flat: ['ROLLED!', 'EZİLDİN!'], whirl: ['WHEEE!', 'VUUU!'], mine: ['KRISH!', 'ŞANGIR!'], bump: ['THUD!', 'TOK!'], land: ['WHUMP!', 'PAT!'], turbo1: ['TURBO!', 'TURBO!'], turbo2: ['MEGA TURBO!', 'MEGA TURBO!'], head: ['BULLSEYE!', 'TAM İSABET!'], block: ['BLOCKED!', 'TUTMADI!'], wave: ['BRRR!', 'BRRR!'], slush: ['SLUSH!', 'ŞLOP!'] };
export const word = k => W[k][tr() ? 1 : 0];
