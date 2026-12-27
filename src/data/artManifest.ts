// Art manifest — wired empty-safe from day one, populated by M5 Gemini/Flux pipeline.
// Maps card name slug (shared across Common/Rare printings) or cardId -> relative WebP URL with content-hash ?v=

export interface ArtManifest {
  playmat: string;
  cards: Record<string, string>;
}

export const ART_MANIFEST: ArtManifest = {
  playmat: './art/playmat/tumult-atlas.svg',
  cards: {},
};

export function cardArtSlug(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function getCardArtUrl(cardId: string, cardName?: string): string | null {
  if (ART_MANIFEST.cards[cardId]) return ART_MANIFEST.cards[cardId];
  if (cardName) {
    const slug = cardArtSlug(cardName);
    if (ART_MANIFEST.cards[slug]) return ART_MANIFEST.cards[slug];
  }
  return null;
}
