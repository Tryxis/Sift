// Where a game's art lives, best first. Steam keeps most art under hashed folders now, so the
// server's store-asset URLs (capsuleImageUrl, heroImageUrl) come first; the fixed CDN paths stay as
// fallbacks for games the server hasn't looked up yet, and for the demo library.

const CDN = "https://cdn.cloudflare.steamstatic.com/steam/apps";

/** The 600×900 portrait cover, then the wide header. */
export function portraitSources({ appId, capsuleImageUrl, headerImageUrl }) {
  return [capsuleImageUrl, `${CDN}/${appId}/library_600x900.jpg`, headerImageUrl].filter(Boolean);
}

/** The wide library banner, then the header. */
export function heroSources({ appId, heroImageUrl, headerImageUrl }) {
  return [heroImageUrl, `${CDN}/${appId}/library_hero.jpg`, headerImageUrl].filter(Boolean);
}
