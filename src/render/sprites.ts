export interface PixelSprite {
  grid: string[]; // rows of palette char keys ('.' transparent)
  palette: Record<string, string>;
}

function drawGridToCanvas(
  ctx: CanvasRenderingContext2D,
  sprite: PixelSprite,
  x: number,
  y: number,
  scale: number,
  flipX = false,
  flashWhite = false,
): void {
  const rows = sprite.grid.length;
  const cols = sprite.grid[0]?.length || 0;
  for (let r = 0; r < rows; r++) {
    const line = sprite.grid[r];
    for (let c = 0; c < cols; c++) {
      const ch = line[c];
      if (ch === '.' || ch === ' ') continue;
      const color = flashWhite ? '#fff7e0' : sprite.palette[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      const dx = flipX ? cols - 1 - c : c;
      ctx.fillRect(Math.round(x + dx * scale), Math.round(y + r * scale), scale, scale);
    }
  }
}

export function renderSprite(
  ctx: CanvasRenderingContext2D,
  sprite: PixelSprite,
  centerX: number,
  bottomY: number,
  scale = 2,
  options?: { flipX?: boolean; flashWhite?: boolean; bobY?: number },
): void {
  const w = (sprite.grid[0]?.length || 0) * scale;
  const h = sprite.grid.length * scale;
  const x = Math.round(centerX - w / 2);
  const y = Math.round(bottomY - h + (options?.bobY || 0));
  drawGridToCanvas(ctx, sprite, x, y, scale, options?.flipX, options?.flashWhite);
}

// Helper: export tiny data-URL portrait for UI cards (PartyStrip, DraftModal, etc.)
const dataUrlCache = new Map<string, string>();
export function getSpriteDataUrl(key: string, scale = 3): string {
  const cacheKey = `${key}_${scale}`;
  if (dataUrlCache.has(cacheKey)) return dataUrlCache.get(cacheKey)!;
  if (typeof document === 'undefined') return '';
  const sprite = SPRITES[key] || SPRITES.slime;
  const w = (sprite.grid[0]?.length || 16) * scale;
  const h = sprite.grid.length * scale;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.imageSmoothingEnabled = false;
  drawGridToCanvas(ctx, sprite, 0, 0, scale);
  const url = canvas.toDataURL();
  dataUrlCache.set(cacheKey, url);
  return url;
}

// Crisp 16x16 Hero Class Sprites (facing right)
const PALADIN: PixelSprite = {
  palette: {
    k: '#101824',
    g: '#e8b949',
    G: '#fae08c',
    w: '#eef2f6',
    s: '#9fb1c7',
    S: '#5f738a',
    b: '#2d58a8',
    f: '#f2c19b',
    c: '#b83b3b',
  },
  grid: [
    '.....kkkkkk.....',
    '....kGGGGGGk....',
    '...kGggssggGk...',
    '...ksssffsssk...',
    '..kSkfkkkkfkSk..',
    '..kSkffffffkSk..',
    '.kcckbbbbbbkSSk.',
    '.kcckgGGGGgkSSk.',
    '.kc.kGbbbbGkSSk.',
    '..k.kbbggbbkwwk.',
    '....kSssssSkggk.',
    '....kSk..kSk..k.',
    '....kSk..kSk....',
    '...kggk..kggk...',
    '...kkkk..kkkk...',
    '................',
  ],
};

const FIGHTER: PixelSprite = {
  palette: {
    k: '#101824',
    r: '#c9433a',
    R: '#eb6e5b',
    s: '#c3cedb',
    S: '#75879e',
    w: '#f4f7fa',
    f: '#f0bc94',
    b: '#6a442b',
    g: '#dfa845',
  },
  grid: [
    '.....kkkkkk.....',
    '....kRRRRRRk....',
    '...kRrrrrrrRk...',
    '...kkffffffkk...',
    '..kSkfkkkkfk.k..',
    '..kSkffffffkwwk.',
    '.kbbkrrrrrrkwwk.',
    '.kbbkRggggRksk..',
    '..k.krbbbbRksk..',
    '....kbbggbbk....',
    '....kSk..kSk....',
    '....kSk..kSk....',
    '....kbb..kbbk...',
    '...kbbb..kbbk...',
    '...kkkk..kkkk...',
    '................',
  ],
};

const ROGUE: PixelSprite = {
  palette: {
    k: '#101824',
    d: '#203b39',
    t: '#367565',
    T: '#58b896',
    s: '#cbd6e0',
    f: '#ecc09d',
    b: '#5c402c',
    g: '#d9a441',
  },
  grid: [
    '.....kkkkkk.....',
    '....kTTTTTTk....',
    '...kTttttttTk...',
    '...ktddffddtk...',
    '...kdTfkkfTdk...',
    '....kffffffk....',
    '...kddddddddk...',
    '..kTktTTTTtkk...',
    '..kTkdtggtdksk..',
    '...kkdttttdkwwk.',
    '....kdb..bdkk...',
    '....kdk..kdk....',
    '....kbb..bbk....',
    '...kbbk..kbbk...',
    '...kkkk..kkkk...',
    '................',
  ],
};

const WIZARD: PixelSprite = {
  palette: {
    k: '#101824',
    b: '#1f4e99',
    B: '#4c94e8',
    c: '#8ad4ff',
    g: '#e8b949',
    f: '#f2c5a0',
    w: '#7a5230',
  },
  grid: [
    '......kkk.......',
    '.....kBBBk......',
    '....kBBgBBk..kc.',
    '...kBBBBBBBk.kck',
    '..kkBBBBBBBkkwk.',
    '...kbbfffbbkkwk.',
    '...kbfkkkfbbkwk.',
    '....kfffffk.kwk.',
    '...kbbbbbbbk.kk.',
    '..kBBbggggbBBk..',
    '..kBBbBBBBbBBk..',
    '...kbbbbbbbbk...',
    '...kBbBBBBbBk...',
    '..kbbgBBBBgbbk..',
    '..kkkkkkkkkkkk..',
    '................',
  ],
};

const CLERIC: PixelSprite = {
  palette: {
    k: '#101824',
    w: '#f5efe0',
    W: '#cfc3a7',
    g: '#e8b949',
    G: '#fae08c',
    b: '#3b73b5',
    f: '#f2c5a0',
  },
  grid: [
    '.....kkkkkk.....',
    '....kGGGGGGk....',
    '...kGwwwwwwGk...',
    '...kwffffffwk.k.',
    '...kwfkkkkfwkGk.',
    '....kffffffkkGk.',
    '...kwwwwwwwwkwk.',
    '..kWWwbbbbwWWwk.',
    '..kWWwgGGgwWWk..',
    '...kwwbGGbwwk...',
    '...kwwwwwwwwk...',
    '...kWwwwwwwWk...',
    '...kWwgGGgwWk...',
    '...kWWggggWWk...',
    '...kkkkkkkkkk...',
    '................',
  ],
};

const RANGER: PixelSprite = {
  palette: {
    k: '#101824',
    g: '#427038',
    G: '#78b058',
    b: '#6e472b',
    B: '#a67042',
    f: '#f0be96',
    w: '#ebe5d3',
    r: '#c9433a',
  },
  grid: [
    '.....kkkkkk.kr..',
    '....kGGGGGGkrk..',
    '...kGggggggGkk..',
    '...kggffffggk.k.',
    '...kgfkkkkfgkBk.',
    '....kffffffk.kBk',
    '...kggBBBBggk.kB',
    '..kGGgbbbbgGGkBk',
    '..kGGgGwwGgGGkBk',
    '...kkbGGGGbkk.k.',
    '....kbb..bbk....',
    '....kgk..kgk....',
    '....kbk..kbk....',
    '...kbbk..kbbk...',
    '...kkkk..kkkk...',
    '................',
  ],
};

// Zelda-inspired Solo Hero (emerald tunic, golden shield, bright blade)
const SOLO_HERO: PixelSprite = {
  palette: {
    k: '#101824',
    g: '#2f824c',
    G: '#5bc26e',
    y: '#e8b949',
    Y: '#fae08c',
    h: '#d9a441',
    f: '#f5c7a3',
    b: '#6e4628',
    s: '#eaf2fa',
    u: '#2c66a8',
  },
  grid: [
    '....kkkkkk......',
    '..kkGGGGGGk.....',
    '.kGGGGggggGk..k.',
    '.kggkhhhhhhk.ksk',
    '..kkkhhffhhkksk.',
    '...kkfkkkkfkksk.',
    '....kffffffk.k..',
    '..kYkGGGGGGkky..',
    '.kYuygYYYYgyuk..',
    '.kYuyGbbbbGyuk..',
    '.kYuyggggggyyk..',
    '..kYkGssssGk....',
    '....kbb..bbk....',
    '...kbbk..kbbk...',
    '...kkkk..kkkk...',
    '................',
  ],
};

// 3 Spirit Companions (12x12 crisp!)
const LUMINA: PixelSprite = {
  palette: {
    k: '#181e2c',
    y: '#f7c948',
    Y: '#fff4ba',
    o: '#e08e36',
    w: '#ffffff',
  },
  grid: [
    '.....yy.....',
    '..y.YwwY.y..',
    '...YwYYwY...',
    '..YwYYYYwY..',
    '.yYwYkYkwYy.',
    '..YwYYYYwY..',
    '...YoYYoY...',
    '..y.YooY.y..',
    '.....yy.....',
    '............',
    '............',
    '............',
  ],
};

const UMBRA: PixelSprite = {
  palette: {
    k: '#101824',
    t: '#266b61',
    T: '#4ec2aa',
    c: '#b3fff0',
    w: '#e8fffb',
    d: '#183d39',
  },
  grid: [
    '.kk......kk.',
    'kTTk....kTTk',
    'kTcwkkkkwcTk',
    '.kTTTTTTTTk.',
    '.kTTkTTkTTk.',
    '.kTTwwwwTTk.',
    '..kTddddTk..',
    '..kTTTTTTk.k',
    '.kdTk..kTdkT',
    '.kkk....kkTk',
    '..........kk',
    '............',
  ],
};

const BRAM: PixelSprite = {
  palette: {
    k: '#101824',
    b: '#8c6230',
    B: '#cfa052',
    g: '#f5d27a',
    w: '#eef5ff',
    c: '#6cc8ff',
  },
  grid: [
    '..kk....kk..',
    '.kggkkkkggk.',
    '.kBBBBBBBBk.',
    'kBBkckkckBBk',
    'kBBkckkckBBk',
    'kBBBgBBgBBBk',
    '.kBbbggbbBk.',
    '.kBbBBBBbBk.',
    '..kBBBBBBk..',
    '..kbb..bbk..',
    '..kkk..kkk..',
    '............',
  ],
};

// Dungeon Monsters (16x16)
const SLIME: PixelSprite = {
  palette: {
    k: '#101824',
    g: '#418f4b',
    G: '#72cf6b',
    l: '#b7f5a3',
    d: '#275933',
  },
  grid: [
    '................',
    '................',
    '................',
    '.....kkkkkk.....',
    '...kkGGGGGGkk...',
    '..kGGllGGGGGGk..',
    '.kGGGlGGGGGGGGk.',
    '.kGGGGGGGGGGGGk.',
    'kGGGkGGGGGGkGGGk',
    'kGGGGGGGGGGGGGGk',
    'kddGGGGGGGGGGddk',
    '.kddddddddddddk.',
    '..kkkkkkkkkkkk..',
    '................',
    '................',
    '................',
  ],
};

const GOBLIN: PixelSprite = {
  palette: {
    k: '#101824',
    g: '#55873e',
    G: '#89c45a',
    y: '#e8b949',
    r: '#b83b3b',
    b: '#69442a',
    s: '#c3cedb',
  },
  grid: [
    '................',
    '..kk......kk....',
    '.kGGk....kGGk...',
    '..kGGGGGGGGk.k..',
    '..kGkyGGykGk.sk.',
    '...kGGGGGGk.ksk.',
    '..kGGrrrrGGksk..',
    '..kbbggggbbk.k..',
    '..kbbggggbbk....',
    '...kbb..bbk.....',
    '...kgk..kgk.....',
    '...kbb..bbk.....',
    '...kkk..kkk.....',
    '................',
    '................',
    '................',
  ],
};

const SKELETON: PixelSprite = {
  palette: {
    k: '#101824',
    w: '#ebe5d5',
    s: '#b3ac9b',
    r: '#c9433a',
    d: '#47433c',
  },
  grid: [
    '.....kkkkkk.....',
    '....kwwwwwwk....',
    '...kwwkwwkwwk...',
    '...kwkdkkdkwk...',
    '....kwwsswwk.k..',
    '....k.w..w.ksk..',
    '...kwwksskwksk..',
    '..kw.kwsswk.sk..',
    '..k..kssssk.k...',
    '....kwk..kwk....',
    '....ksk..ksk....',
    '....kwk..kwk....',
    '...kssk..kssk...',
    '...kkkk..kkkk...',
    '................',
    '................',
  ],
};

const CULTIST: PixelSprite = {
  palette: {
    k: '#101824',
    b: '#233b5c',
    B: '#3a628f',
    c: '#6bd1ff',
    g: '#cfa052',
    d: '#131d2b',
  },
  grid: [
    '......kkkk......',
    '.....kBBBBk.....',
    '....kBBbbBBk.kc.',
    '...kbbddddbbkck.',
    '...kbdckkcdbkck.',
    '...kbbddddbbk.k.',
    '..kBBBBggBBBBk..',
    '..kBBbBBBBbBBk..',
    '..kbbbBBBBbbbk..',
    '..kbbgBBBBgbbk..',
    '.kbbbbbbbbbbbbk.',
    '.kBBBBBBBBBBBBk.',
    '.kbbbbbbbbbbbbk.',
    '.kkkkkkkkkkkkkk.',
    '................',
    '................',
  ],
};

// Re-palette helper for rich dungeon variety across all 16 rooms
function recolor(base: PixelSprite, overrides: Record<string, string>): PixelSprite {
  return {
    grid: base.grid,
    palette: { ...base.palette, ...overrides },
  };
}

// Large 24x24 Boss Sprites!
const BOSS_SENTINEL: PixelSprite = {
  palette: {
    k: '#0e141f',
    s: '#7f91a3',
    S: '#b5c4d4',
    d: '#465463',
    r: '#b85c35',
    g: '#e8b949',
    G: '#ffdf7a',
    e: '#ff5252',
    w: '#eef5ff',
  },
  grid: [
    '........kkkkkkkk........',
    '......kkGGGGGGGGkk......',
    '.....kGSssssssssSGk.....',
    '....kSssrrrrrrrrssSk....',
    '....kSsddekkkeddssSk....',
    '....kSsddekkkeddssSk....',
    '....kSSssssssssssSSk....',
    '..kkGGGGssssssssGGGGkk..',
    '.kGrrSSGGGGGGGGGGSSrrGk.',
    '.kSrrSSssddddddssSSrrSk.',
    'kSSssSSssddGGddssSSssSSk',
    'kSdssSSssddGGddssSSssdSk',
    'kSds.kSssssssssssSk.sdSk',
    'kSds.kSssrrrrrrssSk.sdSk',
    'kwwk.kdddssssssdddk.kGGk',
    '.kk..kdddSssssSdddk..kk.',
    '.....kSssS.kk.SssSk.....',
    '.....kSSSk....kSSSk.....',
    '.....kdddk....kdddk.....',
    '....kSssSk....kSssSk....',
    '....krrrrk....krrrrk....',
    '....kkkkkk....kkkkkk....',
    '........................',
    '........................',
  ],
};

const BOSS_FORGELORD: PixelSprite = {
  palette: {
    k: '#120d10',
    d: '#382a2a',
    r: '#943528',
    R: '#d9532b',
    o: '#f59836',
    y: '#ffe07d',
    s: '#6e6565',
  },
  grid: [
    '...kk..............kk...',
    '..koyk..kkkkkkkk..kyok..',
    '..kRokkkddddddddkkkRok..',
    '...kRRddddRRRRddddRRk...',
    '...kRdddyykddkyydddRk...',
    '...kRddddddddddddddRk...',
    '..kkRRddooooooooddRRkk..',
    '.koyRRddooyyyyooddRRyok.',
    '.kRRssddRooooooRddssRRk.',
    'kRRsssddRRyyyyRRddsssRRk',
    'kRsskkddRRooooRRddkkssRk',
    'kRss.kddddRRRRddddk.ssRk',
    'kRok.kddRddooRddRdk.koRk',
    'kyyk.kddRRddddRRddk.kyyk',
    '.kk..kssddRRRRddssk..kk.',
    '.....kssddk..kddssk.....',
    '.....kdddk....kdddk.....',
    '.....kdddk....kdddk.....',
    '....kRRddk....kddRRk....',
    '....koyddk....kddyok....',
    '....kkkkkk....kkkkkk....',
    '........................',
    '........................',
    '........................',
  ],
};

const BOSS_WEAVER: PixelSprite = {
  palette: {
    k: '#0d1322',
    b: '#23447a',
    B: '#4482c9',
    c: '#80e5ff',
    g: '#e8b949',
    G: '#ffea99',
    w: '#eef7ff',
    d: '#152542',
  },
  grid: [
    '.......kGGk..kGGk.......',
    '......kGccGkkGccGk......',
    '....kkGGggBBBBggGGkk....',
    '...kBBbddddddddddbbBk...',
    '...kBbdcGckkkkcGcdbBk...',
    '...kBbddddddddddddbBk...',
    '..kBBbGGGGbbbbGGGGbBBk..',
    '.kGccBbbBBBBBBBBbbBccGk.',
    '.kGcckbbBggGGggBbbkccGk.',
    '..kkk.kbbBGccGBbbk.kkk..',
    '..kGg.kbbBggggBbbk.gGk..',
    '.kGcg.kbbbbbbbbbbk.gcGk.',
    '..kkk.kBbbGGGGbbBk.kkk..',
    '......kBBbbbbbbBBk......',
    '.....kBBbbBBBBbbBBk.....',
    '.....kbbgBBccBBgbbk.....',
    '....kbbbBBBBBBBBbbbk....',
    '....kBBgBbbbbbbBgBBk....',
    '...kBBBBbggggggbBBBBk...',
    '...kddddddddddddddddk...',
    '...kkkkkkkkkkkkkkkkkk...',
    '........................',
    '........................',
    '........................',
  ],
};

const BOSS_AEONARCH: PixelSprite = {
  palette: {
    k: '#090b12',
    d: '#242b38',
    s: '#6a7a91',
    g: '#e0a938',
    G: '#ffea9c',
    c: '#7ae8ff',
    r: '#e84a5f',
    w: '#ffffff',
  },
  grid: [
    '..kk...kkGGGGGGkk...kk..',
    '.kGGk.kGggddddggGk.kGGk.',
    '.kGcGkGgdssccssdGgkkcGk.',
    '..kGgggdskrrrrksdgggGk..',
    '...kgggdskwkkwksdgggk...',
    '..kGGGGddssccssddGGGGk..',
    '.kGGdssGGGGggGGGGssdGGk.',
    'kGGddssgddGccGddgssddGGk',
    'kGddsssgddGwwGddgssddGGk',
    'kGdsskkggdGccGdgkkssdGGk',
    '.kkk.kGGddGGGGddGGk.kkk.',
    '.krc.kGddddggddddGk.crk.',
    '.kGw.kdsddGrrGddsdk.wGk.',
    '..kk.kdssddGGddssdk.kk..',
    '.....kssddgGGgddssk.....',
    '....ksssddggggddsssk....',
    '....kddssddddddssddk....',
    '....kGGdssddddssdGGk....',
    '...kGGddssggggssddGGk...',
    '...kddddddddddddddddk...',
    '...kkkkkkkkkkkkkkkkkk...',
    '........................',
    '........................',
    '........................',
  ],
};

export const SPRITES: Record<string, PixelSprite> = {
  // Party classes
  paladin: PALADIN,
  fighter: FIGHTER,
  rogue: ROGUE,
  wizard: WIZARD,
  cleric: CLERIC,
  ranger: RANGER,
  // Solo
  solo_hero: SOLO_HERO,
  lumina: LUMINA,
  umbra: UMBRA,
  bram: BRAM,
  // D1 enemies
  slime: SLIME,
  goblin: GOBLIN,
  skeleton: SKELETON,
  cultist: CULTIST,
  // D2 enemies (warm volcanic recolors)
  imp: recolor(GOBLIN, { g: '#9c2d25', G: '#e05b38', y: '#ffe07d', r: '#4a1b1b' }),
  hound: recolor(SLIME, { g: '#a63e22', G: '#eb7f36', l: '#ffd67a', d: '#4f1e14' }),
  ash_knight: recolor(SKELETON, { w: '#807672', s: '#4d4644', r: '#f27935' }),
  golem: recolor(BOSS_SENTINEL, { s: '#5e504c', S: '#917a73', r: '#f27935', g: '#f5b841', G: '#ffe38c' }),
  // D3 enemies (celestial brass/cyan)
  wisp: recolor(SLIME, { g: '#2d72a6', G: '#63c5ff', l: '#d6f7ff', d: '#193d61' }),
  sentry: recolor(SKELETON, { w: '#cfa052', s: '#8f692b', r: '#66d6ff' }),
  stalker: recolor(CULTIST, { b: '#1e324a', B: '#345882', c: '#ffea94', g: '#58b896' }),
  sage: recolor(CULTIST, { b: '#2b476e', B: '#558ac9', c: '#fff0ad', g: '#f0b848' }),
  // D4 enemies (obsidian/gold/crimson)
  zealot: recolor(CULTIST, { b: '#282c38', B: '#4e5466', c: '#e84a5f', g: '#e8b949' }),
  wraith: recolor(SKELETON, { w: '#99b0c7', s: '#52657a', r: '#ffea8a' }),
  eclipse_knight: recolor(SKELETON, { w: '#465061', s: '#252b36', r: '#e8b949' }),
  herald: recolor(CULTIST, { b: '#1c202b', B: '#464f63', c: '#ffea99', g: '#e84a5f' }),
  // Bosses
  boss_sentinel: BOSS_SENTINEL,
  boss_forgelord: BOSS_FORGELORD,
  boss_weaver: BOSS_WEAVER,
  boss_aeonarch: BOSS_AEONARCH,
};
