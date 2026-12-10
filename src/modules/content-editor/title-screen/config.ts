// Every tunable value of the title-screen visual editor lives here (see docs/GUIDE_MODIFICATIONS.md, section 35).
export const TITLE_EDITOR = {
  /** Game logical screen (the game draws its title screen on 800×450). */
  screen: { w: 800, h: 450 },
  /** Values used when the pack does not set them (mirror the game's own defaults). */
  defaults: {
    skyTop: '#2d2a55', skyBottom: '#7a5a8a', ground: '#b89c78', groundY: 300,
    logo: { x: 400, y: 120, imageW: 440, imageH: 170, lines: [{ size: 70, dy: 0 }, { size: 60, dy: 64 }] },
    titleLines: ['SYSTEM', 'CRUSHERS'], titleColors: ['#ffffff', '#ffdd33'],
    image: { w: 800, h: 450 }, scale: 1.8, charImage: { w: 64, h: 96 },
    hintY: 436,
  },
  /** Placeholder silhouette of a character at scale 1 (feet on y, centred on x). */
  character: { w: 36, h: 64 },
  /** What « ＋ Personnage » / « ＋ Image » add to the pack. */
  newCharacter: { skin: 'hero', equip: {}, x: 400, y: 300, face: 1, scale: 1.8, sway: 0, swaySpeed: 1 },
  newImage: { image: '', x: 0, y: 0, w: 800, h: 450, alpha: 1, bob: 0, bobSpeed: 1 },
  /** Dragging: positions are rounded to this step (px); the anchor may leave the screen by this margin. */
  snapPx: 1, margin: 200,
  /** Preview colours. */
  colors: { select: '#ffdd33', character: '#4aa3ff', ghost: '#ffffff55', image: '#3ddc84', fontLogo: 'Impact, "Arial Black", sans-serif' },
};
