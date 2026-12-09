/**
 * Pieces stacked to draw the transparent player ghost (scale reference) behind every non-character sprite.
 * Lowest first. Change an item to see another look; remove them all to get a plain silhouette.
 * (Size, anchor and frame come from the `character` section of adapter.json.)
 */
export const SHIN_SCALE_LAYERS = [
  'layer.body.base', 'layer.mouth.smile', 'layer.eyes.round', 'layer.brows.straight', 'layer.hair.short',
  'layer.shoes.sneakers', 'layer.pants.jeans', 'layer.shirt.tee',
];
