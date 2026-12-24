export function homeImage(name: string) {
  return `/images/home/v2/${name}.webp`;
}

const categoryArt = new Map([
  ['dogs', 'pet-dog'],
  ['cats', 'pet-cat'],
  ['birds', 'pet-bird'],
  ['rabbits', 'pet-rabbit'],
]);

export function categoryImage(slug: string) {
  const asset = categoryArt.get(slug.toLowerCase());
  return asset ? homeImage(asset) : null;
}

const seedMedia = new Map([
  ['seed/products/adult-cat-dry-food.webp', homeImage('cat-food')],
  ['seed/products/dog-play-ball.webp', homeImage('ball-and-rope')],
]);

export function catalogImage(storageKey: string) {
  const seedAsset = seedMedia.get(storageKey);
  if (storageKey.startsWith('seed/')) return seedAsset ?? null;
  if (!/^(?:[\w-]+\/)*[\w-]+\.(?:jpe?g|png|webp)$/i.test(storageKey)) {
    return null;
  }
  if (storageKey.startsWith('uploads/'))
    return `/images/catalog/media/${storageKey.slice('uploads/'.length)}`;
  return `/images/catalog/${storageKey}`;
}
