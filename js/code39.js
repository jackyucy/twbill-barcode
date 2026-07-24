// Code 39 條碼產生器 —— 輸出 SVG，無外部相依
//
// 每個字元由 9 個元素組成（5 條線 bar + 4 個間隔 space，交錯排列），
// 其中恰有 3 個是「寬」元素。字元之間以一個窄間隔分開。
// n = narrow（窄）, w = wide（寬）

const CODE39_PATTERNS = {
  '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn',
  '4': 'nnnwwnnnw', '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw',
  '8': 'wnnwnnwnn', '9': 'nnwwnnwnn',
  'A': 'wnnnnwnnw', 'B': 'nnwnnwnnw', 'C': 'wnwnnwnnn', 'D': 'nnnnwwnnw',
  'E': 'wnnnwwnnn', 'F': 'nnwnwwnnn', 'G': 'nnnnnwwnw', 'H': 'wnnnnwwnn',
  'I': 'nnwnnwwnn', 'J': 'nnnnwwwnn', 'K': 'wnnnnnnww', 'L': 'nnwnnnnww',
  'M': 'wnwnnnnwn', 'N': 'nnnnwnnww', 'O': 'wnnnwnnwn', 'P': 'nnwnwnnwn',
  'Q': 'nnnnnnwww', 'R': 'wnnnnnwwn', 'S': 'nnwnnnwwn', 'T': 'nnnnwnwwn',
  'U': 'wwnnnnnnw', 'V': 'nwwnnnnnw', 'W': 'wwwnnnnnn', 'X': 'nwnnwnnnw',
  'Y': 'wwnnwnnnn', 'Z': 'nwwnwnnnn',
  '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '$': 'nwnwnwnnn',
  '/': 'nwnwnnnwn', '+': 'nwnnnwnwn', '%': 'nnnwnwnwn', '*': 'nwnnwnwnn',
};

/**
 * 把文字轉成 Code 39 的 SVG 字串。
 * @param {string} text 要編碼的內容（不含前後的 * 起訖符，本函式會自動加）
 * @param {object} opts narrow: 窄元素寬度(px), ratio: 寬窄比, height: 條碼高度(px), showText: 是否在下方顯示文字
 * @returns {string} SVG 標記
 */
function encodeCode39(text, opts = {}) {
  const narrow = opts.narrow ?? 2;
  const ratio = opts.ratio ?? 3;
  const height = opts.height ?? 90;
  const showText = opts.showText ?? true;
  const wide = narrow * ratio;

  const upper = String(text).toUpperCase();
  for (const ch of upper) {
    if (ch === '*') throw new Error('內容不可包含 * （這是 Code 39 的起訖符）');
    if (!(ch in CODE39_PATTERNS)) throw new Error(`Code 39 不支援此字元：「${ch}」`);
  }

  // 前後加上起訖符 *
  const full = '*' + upper + '*';
  const textHeight = showText ? 22 : 0;
  const quietZone = narrow * 10; // 條碼前後的靜區，掃描器需要

  let x = quietZone;
  let bars = '';

  full.split('').forEach((ch, idx) => {
    const pattern = CODE39_PATTERNS[ch];
    for (let i = 0; i < 9; i++) {
      const w = pattern[i] === 'w' ? wide : narrow;
      // 偶數索引(0,2,4,6,8)是線條，奇數是間隔
      if (i % 2 === 0) {
        bars += `<rect x="${x}" y="0" width="${w}" height="${height}" fill="#000"/>`;
      }
      x += w;
    }
    // 字元間隔（最後一個字元後不用加）
    if (idx < full.length - 1) x += narrow;
  });

  const totalWidth = x + quietZone;
  const label = showText
    ? `<text x="${totalWidth / 2}" y="${height + 17}" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="15" letter-spacing="1.5" fill="#000">${escapeXml(upper)}</text>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth}" height="${height + textHeight}" viewBox="0 0 ${totalWidth} ${height + textHeight}" role="img" aria-label="條碼 ${escapeXml(upper)}"><rect width="${totalWidth}" height="${height + textHeight}" fill="#fff"/>${bars}${label}</svg>`;
}

function escapeXml(s) {
  return s.replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { encodeCode39, CODE39_PATTERNS };
}
