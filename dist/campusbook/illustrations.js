// The room portraits use one axonometric projection so their furniture and walls
// read at the same scale as the visitor moves between spaces.
const ink = {
  wall: '#2f625a', wallDark: '#25594f', floor: '#32665a', edge: '#8fb6a4',
  line: '#d1dfc0', dim: '#7fa594', light: '#abc6a5', top: '#a8c4a6',
  side: '#507f6b', shade: '#3c6857', dark: '#224f46', glass: '#4d7e6d'
};

function point([x, y, z = 0]) {
  return [135 + 1.82 * (x - y), 43 + 0.67 * (x + y) - 1.02 * z]
    .map(n => Math.round(n * 10) / 10).join(',');
}

function shape(vertices, fill, stroke = ink.line, weight = 0.8) {
  return '<polygon points="' + vertices.map(point).join(' ') + '" fill="' + fill +
    '" stroke="' + stroke + '" stroke-width="' + weight + '"/>';
}

function line(vertices, stroke = ink.line, weight = 0.7) {
  return '<polyline points="' + vertices.map(point).join(' ') +
    '" fill="none" stroke="' + stroke + '" stroke-width="' + weight + '"/>';
}

function box(x, y, z, w, d, h, top = ink.top, side = ink.side, edge = ink.line) {
  const t = z + h;
  return shape([[x,y+d,z],[x+w,y+d,z],[x+w,y+d,t],[x,y+d,t]], side, edge) +
    shape([[x+w,y,z],[x+w,y+d,z],[x+w,y+d,t],[x+w,y,t]], ink.shade, edge) +
    shape([[x,y,t],[x+w,y,t],[x+w,y+d,t],[x,y+d,t]], top, edge);
}

function chair(x, y, back = 'rear') {
  const w = 7, d = 6;
  let output = '';
  for (const [a,b] of [[0,0],[w,0],[0,d],[w,d]]) {
    output += line([[x+a,y+b,5],[x+a+(a ? 0.4 : -0.4),y+b,0.2]], ink.light, 0.95);
  }
  output += box(x,y,5,w,d,1.1,'#78a58c',ink.shade);
  const by = y + (back === 'rear' ? 0 : d);
  return output + shape([[x,by,6.1],[x+w,by,6.1],[x+w,by,11],[x,by,11]],
    '#649179', ink.line);
}

function table(x,y,w,d,h,top = ink.top) {
  let legs = '';
  for (const [dx,dy] of [[2,1.5],[w-2,1.5],[2,d-1.5],[w-2,d-1.5]]) {
    legs += line([[x+dx,y+dy,h],[x+dx,y+dy,0.1]], ink.light, 1.4);
  }
  return legs + box(x,y,h,w,d,1.3,top,ink.shade);
}

function architecture() {
  const w = 82, d = 56, h = 33;
  let art = box(0,0,-2.3,w,d,2.3,ink.floor,ink.wallDark,ink.edge);
  for (let x = 10; x < w; x += 10) art += line([[x,0,0],[x,d,0]], '#4b7868', 0.45);
  for (let y = 8; y < d; y += 8) art += line([[0,y,0],[w,y,0]], '#4b7868', 0.45);
  art += shape([[0,0,0],[0,d,0],[0,d,h],[0,0,h]],ink.wallDark,ink.edge) +
    shape([[0,0,0],[w,0,0],[w,0,h],[0,0,h]],ink.wall,ink.edge);
  art += line([[0,d,2],[0,0,2],[w,0,2]], ink.dim, 0.7);
  art += box(-0.6,0,h,1.2,d,0.5,'#89a997',ink.side,ink.edge) +
    box(0,-0.6,h,w,1.2,0.5,'#89a997',ink.side,ink.edge);
  // High clerestory windows give each cutaway the same orientation.
  art += shape([[0,6,12],[0,46,12],[0,46,27.5],[0,6,27.5]],ink.glass,ink.light,0.95);
  for (const y of [16,26,36]) art += line([[0,y,12],[0,y,27.5]],ink.line,0.85);
  art += line([[0,6,20],[0,46,20]],ink.light,0.55);
  art += line([[0.7,5,11.4],[0.7,47,11.4]],ink.line,1);
  return art;
}

function panel(x1,x2,z1,z2,fill) {
  return shape([[x1,0.6,z1],[x2,0.6,z1],[x2,0.6,z2],[x1,0.6,z2]],fill,ink.light,0.95);
}

function meeting() {
  let art = panel(20,54,13.5,27.5,'#8fae95');
  art += line([[39,1,13],[52,1,13]],ink.line,1.1);
  for (const x of [18,35,52]) art += chair(x,14);
  art += table(15,21,49,13,10);
  art += shape([[26,24,11.4],[31,24,11.4],[31,28,11.4],[26,28,11.4]],'#d7ddba',ink.side,0.5);
  art += box(45,25,11.4,5,4,0.4,ink.shade,ink.dark,ink.light);
  for (const x of [18,35,52]) art += chair(x,35,'front');
  return art;
}

function monitor(x,y,z) {
  let art = box(x+2,y,z,3,2.5,0.5,ink.side,ink.shade);
  art += line([[x+3.5,y+1,z+0.4],[x+3.5,y+1,z+3]],ink.light,1);
  art += shape([[x,y+1,z+3],[x+7,y+1,z+3],[x+7,y+1,z+8],[x,y+1,z+8]],ink.dark,ink.line,0.85);
  return art;
}

function lab(computers) {
  let art = panel(13,45,14,28,computers ? '#739b85' : '#99b59a');
  art += box(54,2,0,20,6,9,ink.top,ink.side);
  art += line([[64,8.1,1],[64,8.1,8]],ink.dim,0.6);
  for (const [x,y] of [[13,13],[42,31]]) {
    art += chair(x+5,y-4);
    art += table(x,y,23,9,10);
    if (computers) {
      art += monitor(x+3,y+3,11.4) + monitor(x+13,y+3,11.4);
    } else {
      art += line([[x+6,y+4,11.4],[x+6,y+4,15],[x+8,y+4,15]],ink.line,1.2);
      art += shape([[x+5,y+4,11.5],[x+10,y+4,11.5],[x+10,y+7,11.5],[x+5,y+7,11.5]],ink.shade,ink.light,0.55);
      art += box(x+14,y+4,11.4,4,2,1.2,'#e0dfb7',ink.shade);
    }
    art += chair(x+6,y+10,'front');
  }
  return art;
}

function shelves(x,w) {
  let art = box(x,1,0,w,5,23,ink.side,ink.wallDark);
  for (const z of [6.5,13.7,20.5]) {
    for (let a=2; a<w-2; a+=2.6) {
      const z1 = z - 2.7 - ((a*3)%2);
      art += line([[x+a,6.1,z1],[x+a+0.3,6.1,z]],a%2 < 1 ? ink.light : ink.dim,1.2);
    }
    art += line([[x,6.1,z],[x+w,6.1,z]],ink.edge,0.85);
  }
  return art;
}

function media() {
  let art = shelves(8,24) + shelves(34,24);
  art += chair(26,18) + chair(44,18);
  art += table(21,23,34,11,9.5);
  art += box(28,26,10.8,6,4,0.65,'#d1d6ad',ink.side) +
    box(31,26.5,11.4,4,3,0.55,ink.light,ink.side);
  art += chair(29,35,'front') + chair(45,35,'front');
  return art;
}

function music() {
  let art = '';
  for (let x=12; x<63; x+=10) art += panel(x,x+6,13,27,ink.shade);
  // Upright piano with keys and a separate bench.
  art += box(17,6,0,29,6,14,ink.shade,ink.dark);
  art += box(17,6,14,29,4,5,ink.side,ink.dark);
  art += box(17,12,9.5,29,3.6,1.3,'#cfdbb9',ink.side);
  for (let x=18.3; x<45; x+=1.6) art += line([[x,12,10.9],[x,15.6,10.9]],ink.shade,0.45);
  art += table(23,18,17,4.5,6.1,ink.side);
  for (const [x,y] of [[49,26],[30,38]]) {
    art += line([[x,y,0],[x,y,13]],ink.light,1);
    art += line([[x-2.5,y+1.5,0],[x,y,2],[x+2.5,y+1.5,0]],ink.light,0.8);
    art += shape([[x-3.5,y,11],[x+3.5,y,11],[x+3.5,y-1,16],[x-3.5,y-1,16]],
        '#87a98e',ink.line,0.8);
    art += chair(x+6,y+5,'front');
  }
  return art;
}

function studio(dance) {
  let art = '';
  if (dance) {
    for (let x=8; x<=58; x+=17) art += panel(x,x+15,5,28,'#709b88');
    art += line([[9,3.5,10],[72,3.5,10]],ink.line,1.35);
    for (const x of [12,38,69]) art += line([[x,0.6,7],[x,3.5,8],[x,3.5,10]],ink.light,0.9);
    art += table(8,39,15,5.5,6,ink.side);
    return art;
  }
  art += shelves(49,20);
  for (const [x,y] of [[13,12],[40,30]]) {
    art += line([[x,y+9,0],[x+3,y+3,19],[x+7,y+9,0]],ink.light,1.4);
    art += line([[x+3,y+3,19],[x+5,y-2,0]],ink.light,1.1);
    art += shape([[x-1,y+6,7],[x+9,y+6,7],[x+9,y+3,18],[x-1,y+3,18]],
       '#b1c6a6',ink.line);
    art += chair(x+10,y+11,'front');
  }
  return art;
}

export function roomIllustration(room = {}) {
  const tag = [room.name,room.type].join(' ').toLowerCase();
  let furnishings;
  if (/lab/.test(tag)) furnishings = lab(/computer/.test(tag));
  else if (/media|library/.test(tag)) furnishings = media();
  else if (/dance|art studio/.test(tag)) furnishings = studio(/dance/.test(tag));
  else if (/music|practice|drum/.test(tag)) furnishings = music();
  else furnishings = meeting();
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 145" aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid meet">' +
    '<rect width="320" height="145" fill="#0c4540"/>' +
    '<g fill="none" stroke="#296057" stroke-width=".55"><path d="M15 10v5m-2.5-2.5h5m285 0h5m-2.5-2.5v5M15 130v5m-2.5-2.5h5m285 0h5m-2.5-2.5v5"/>' +
    '<path d="M18 91l100 37m79 4l106-39M22 84l101 37m91 6l83-31" stroke-dasharray="2 4"/></g>' +
    '<g stroke-linecap="round" stroke-linejoin="round">' + architecture() + furnishings + '</g></svg>';
}
