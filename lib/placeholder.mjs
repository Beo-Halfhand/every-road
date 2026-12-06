// A placeholder picture: a dark card with the picture's name, 1280x800, so a story plays before any art exists.
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export function placeholderSvg(label, sticker = false) {
  if (sticker) return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
<ellipse cx="256" cy="300" rx="180" ry="200" fill="#efe6d2" stroke="#8f877a" stroke-width="6" stroke-dasharray="14 10"/>
<text x="256" y="310" text-anchor="middle" font-family="Georgia, serif" font-size="52" fill="#5d574e">${esc(label)}</text>
</svg>
`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="800" viewBox="0 0 1280 800">
<defs><radialGradient id="g" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="#2a2620"/><stop offset="1" stop-color="#0b0b0d"/></radialGradient></defs>
<rect width="1280" height="800" fill="url(#g)"/>
<rect x="40" y="40" width="1200" height="720" fill="none" stroke="#3a352e" stroke-width="2" stroke-dasharray="10 10"/>
<text x="640" y="380" text-anchor="middle" font-family="Georgia, serif" font-size="56" fill="#8f877a">${esc(label)}</text>
<text x="640" y="440" text-anchor="middle" font-family="system-ui, sans-serif" font-size="22" letter-spacing="4" fill="#5d574e">PLACEHOLDER PICTURE</text>
</svg>
`;
}
