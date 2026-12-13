const ink = '#29253a',
  cream = '#fff9df',
  pink = '#ff9083',
  gold = '#ffc04e',
  blue = '#6fc6f9',
  mint = '#5ed6b1';
export function icon(id: string) {
  let paths = '';
  function box(x: number, y: number, w: number, h: number, c = ink) {
    paths += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + c + '"/>';
  }
  function tile(x: number, y: number, w: number, h: number, c: string) {
    box(x + 1, y, w - 2, h);
    box(x, y + 1, w, h - 2);
    box(x + 1, y + 1, w - 2, h - 2, c);
  }
  switch (id) {
    case 'friend':
    case 'cat':
      box(2, 2, 3, 3);
      box(11, 2, 3, 3);
      box(3, 3, 3, 2);
      box(10, 3, 3, 2);
      box(1, 5, 14, 7);
      box(2, 4, 12, 9);
      box(4, 13, 8, 1);
      if (id === 'friend') box(2, 6, 12, 6, cream);
      for (const x of [4, 10]) {
        box(x, 7, 2, 2, id === 'cat' ? cream : ink);
        box(x - 1, 10, 2, 1, pink);
      }
      box(7, 9, 2, 1, pink);
      break;
    case 'heart':
      for (const x of [1, 8]) {
        box(x + 1, 2, 5, 8);
        box(x, 3, 7, 6);
        box(x + 1, 4, 5, 4, '#ff635b');
        box(x + 2, 3, 3, 1, '#ff635b');
      }
      for (let i = 0; i < 6; i++) {
        box(2 + i, 9 + i, 12 - i * 2, 1);
        if (i < 5) box(3 + i, 8 + i, 10 - i * 2, 1, '#ff635b');
      }
      box(4, 4, 2, 2, cream);
      break;
    case 'down':
      box(7, 1, 2, 9);
      for (let j = 0; j < 4; j++) {
        box(3 + j, 6 + j, 2, 2);
        box(11 - j, 6 + j, 2, 2);
      }
      box(2, 11, 2, 3);
      box(12, 11, 2, 3);
      box(2, 13, 12, 2);
      break;
    case 'game':
      tile(1, 4, 14, 8, '#f9f7f0');
      for (const x of [1, 11]) {
        tile(x, 9, 4, 5, '#c8bcdb');
        box(x + 1, 8, 2, 3, cream);
      }
      box(3, 7, 4, 2);
      box(4, 6, 2, 4);
      box(9, 8, 2, 2, '#5472cb');
      box(11, 6, 2, 2, '#ee5447');
      break;
    case 'paw':
      for (const [x, y] of [
        [0, 5],
        [4, 2],
        [8, 2],
        [12, 5],
      ])
        tile(x, y, 4, 5, pink);
      tile(3, 8, 10, 7, pink);
      box(6, 8, 4, 1, pink);
      break;
    case 'sound':
    case 'mute':
      box(1, 6, 4, 5);
      for (let i = 0; i < 4; i++) box(4 + i, 5 - i, 1, 7 + i * 2);
      if (id === 'mute') {
        for (let j = 0; j < 5; j++) {
          box(10 + j, 6 + j, 2, 1);
          box(14 - j, 6 + j, 2, 1);
        }
      } else {
        box(10, 6, 1, 5);
        box(13, 5, 1, 7);
        box(12, 4, 1, 1);
        box(12, 12, 1, 1);
      }
      break;
    case 'fish':
      for (let i = 0; i < 4; i++) box(1 + i, 4 + i, 1, 9 - 2 * i);
      tile(4, 5, 11, 7, blue);
      box(6, 4, 7, 1);
      box(6, 12, 7, 1);
      box(11, 7, 2, 2);
      box(6, 6, 3, 1, cream);
      break;
    case 'cool':
      box(0, 5, 16, 2);
      for (const x of [1, 9]) {
        box(x, 7, 6, 3);
        box(x + 1, 10, 4, 1);
        box(x + 1, 7, 2, 1, cream);
        box(x + 1, 8, 1, 1, cream);
      }
      break;
    case 'keys':
      tile(0, 3, 16, 10, '#c9bafa');
      for (let i = 2; i < 15; i += 3) {
        box(i, 5, 2, 1);
        box(i, 7, 2, 1);
      }
      box(4, 10, 8, 1);
      break;
    case 'warn':
      for (let j = 0; j < 7; j++) {
        box(7 - j, 1 + j * 2, 2 + 2 * j, 2);
        if (j) box(8 - j, 2 + j * 2, 2 * j, 1, pink);
        if (j > 1) box(9 - j, 1 + j * 2, 2 * j - 2, 1, pink);
      }
      box(7, 6, 2, 4);
      box(7, 11, 2, 1);
      box(1, 14, 14, 1);
      break;
    case 'box':
      tile(5, 1, 6, 5, gold);
      tile(1, 4, 14, 10, '#ff7552');
      box(2, 10, 12, 3, '#e14a30');
      box(2, 5, 12, 1, '#ffbc70');
      box(1, 8, 14, 1);
      tile(6, 7, 4, 4, gold);
      break;
    case 'photo':
      tile(1, 2, 14, 12, cream);
      box(3, 4, 10, 8, blue);
      box(4, 5, 2, 2, gold);
      for (let j = 0; j < 5; j++) box(9 - j, 7 + j, 1 + 2 * Math.min(3, j), 1, '#328c78');
      box(3, 10, 4, 2, mint);
      break;
    case 'pdf':
    case 'resume':
    case 'copybook':
      tile(2, 1, 12, 14, id === 'copybook' ? '#ffdbb8' : cream);
      if (id === 'pdf') {
        tile(0, 6, 16, 7, '#fc6255');
        paths +=
          '<text x="2" y="11" fill="white" font-size="5" font-family="Arial" font-weight="900">PDF</text>';
      } else if (id === 'resume') {
        box(4, 3, 4, 4, blue);
        box(9, 4, 3, 1);
        box(9, 6, 3, 1);
        box(4, 9, 8, 1);
        box(4, 11, 6, 1);
      } else
        for (let i = 4; i <= 12; i += 4) {
          box(i, 3, 1, 10, '#de6c47');
          box(4, i, 9, 1, '#de6c47');
        }
      break;
    case 'salary':
      tile(2, 1, 12, 14, mint);
      tile(4, 3, 8, 4, cream);
      for (const y of [8, 11]) for (const x of [4, 7, 10]) box(x, y, 2, 2, x === 10 ? gold : ink);
      break;
    case 'room':
      tile(2, 4, 12, 8, '#bc9bfc');
      tile(1, 8, 14, 5, '#e1ccff');
      box(2, 13, 2, 2);
      box(12, 13, 2, 2);
      box(7, 5, 1, 3);
      break;
    case 'receipt':
      tile(2, 4, 12, 10, '#ff9966');
      tile(4, 1, 8, 7, cream);
      box(3, 7, 10, 1);
      box(5, 10, 6, 2);
      box(6, 3, 4, 1);
      box(6, 5, 3, 1);
      break;
    default:
      tile(1, 3, 14, 11, gold);
      tile(2, 4, 12, 9, cream);
      box(4, 6, 4, 5, pink);
      box(9, 7, 3, 1);
      box(9, 9, 3, 1);
      tile(6, 1, 4, 4, blue);
  }
  return '<svg aria-hidden="true" viewBox="0 0 16 16" shape-rendering="crispEdges">' + paths + '</svg>';
}
