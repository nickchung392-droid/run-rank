// CampusBook's schematic follows the PAS L10 and L20 floor printouts.
// Coordinates are traced in a shared drawing space; room codes follow the printed order.
export const rooms = [
  { id: "101M", name: "Media Center", floor: 1, type: "Media" },
  { id: "102A", name: "Music Room", floor: 1, type: "Music" },
  { id: "104A", name: "Dance Room", floor: 1, type: "Dance" },
  { id: "103A", name: "Multi-Interactive Room", floor: 1, type: "Activity" },
  { id: "101A", name: "Drum Room", floor: 1, type: "Music" },
  { id: "105A", name: "Practice Room", floor: 1, type: "Music" },
  { id: "202M", name: "Meeting Room 1", floor: 2, type: "Meeting" },
  { id: "203M", name: "Meeting Room 2", floor: 2, type: "Meeting" },
  { id: "204M", name: "Meeting Room 3", floor: 2, type: "Meeting" },
  { id: "202S", name: "Computer Lab", floor: 2, type: "Lab" },
  { id: "203S", name: "Lab 203S", floor: 2, type: "Lab" },
  { id: "204S", name: "Lab 204S", floor: 2, type: "Lab" },
  { id: "205S", name: "Lab 205S", floor: 2, type: "Lab" },
  { id: "206S", name: "Lab 206S", floor: 2, type: "Lab" },
  { id: "201A", name: "Art Studio", floor: 2, type: "Art" }
];

const polygon = (points, className = "context") =>
  `<polygon points="${points}" class="${className}"/>`;
const rect = (x, y, w, h, className = "context") =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" class="${className}"/>`;
const line = (x1, y1, x2, y2, className = "detail") =>
  `<path d="M${x1} ${y1}L${x2} ${y2}" class="${className}"/>`;
function label(x, y, value, className = "landmark") {
  return `<text x="${x}" y="${y}" class="${className}" text-anchor="middle" dominant-baseline="middle">${value}</text>`;
}

// Split flights have the same orientation as the stairs they represent.
function stairs(x, y, width, height, horizontal = false) {
  const steps = Array.from({ length: 10 }, (_, i) => {
    const offset = (i + 1) / 11;
    return horizontal ? line(x + width * offset, y, x + width * offset, y + height)
      : line(x, y + height * offset, x + width, y + height * offset);
  });
  return rect(x, y, width, height, "stairwell") + steps.join("") +
    (horizontal ? line(x, y + height / 2, x + width, y + height / 2) :
      line(x + width / 2, y, x + width / 2, y + height));
}

function door(x, y, rotation = 0, size = 15) {
  return `<g class="door" aria-hidden="true" transform="translate(${x} ${y}) rotate(${rotation})">
    <path d="M1 0h${size - 1}" class="opening"/>
    <path d="M0 0v${-size}a${size} ${size} 0 0 1 ${size} ${size}" class="swing"/>
  </g>`;
}

const schematicRooms = {
  "101M": { points: "54,645 79,645 79,685 195,685 182,855 54,855", x: 118, y: 786, lines: ["Media", "Center"] },
  "101A": { points: "669,353 723,353 723,417 669,417", x: 696, y: 386, lines: ["Drum"], compact: true },
  "102A": { points: "669,190 742,190 742,351 669,351", x: 705, y: 274, lines: ["Music"] },
  "103A": { points: "669,87 853,87 853,190 669,190", x: 761, y: 136, lines: ["Multi-Interactive"] },
  "104A": { points: "777,190 853,190 853,351 777,351", x: 815, y: 275, lines: ["Dance"] },
  "105A": { points: "793,353 853,353 853,417 793,417", x: 823, y: 386, lines: ["Practice"], compact: true },
  "202M": { points: "44,532 144,532 144,630 44,630", x: 94, y: 576, lines: ["Meeting 1"] },
  "203M": { points: "109,465 144,465 144,530 109,530", x: 126, y: 500, lines: ["2"], micro: true },
  "204M": { points: "44,465 108,465 108,530 44,530", x: 76, y: 500, lines: ["3"], micro: true },
  "202S": { points: "271,264 395,264 395,362 271,362", x: 333, y: 308, lines: ["Computer", "Lab"] },
  "203S": { points: "271,158 374,158 374,232 395,232 395,263 271,263", x: 324, y: 204, lines: ["Lab"] },
  "204S": { points: "376,158 473,158 473,232 376,232", x: 424, y: 194, lines: ["Lab"] },
  "205S": { points: "475,158 577,158 577,263 454,263 454,232 475,232", x: 525, y: 208, lines: ["Lab"] },
  "206S": { points: "454,264 577,264 577,362 454,362", x: 516, y: 308, lines: ["Lab"] },
  "201A": { points: "677,89 828,89 828,130 871,130 871,428 677,428", x: 774, y: 257, lines: ["Art Studio"] }
};

function interactiveRoom(room, selected, blocked) {
  const shape = schematicRooms[room.id];
  const classes = ["map-room"];
  if (blocked.has(room.id)) classes.push("booked");
  if (selected === room.id) classes.push("selected");
  const cx = shape.x;
  const cy = shape.y;
  const names = shape.lines.map((value, i) =>
    label(cx, cy - ((shape.lines.length - 1) * 10) + 19 * i - (shape.micro ? 0 : 5), value,
      shape.micro ? "room-title micro" : shape.compact ? "room-title compact" : "room-title")).join("");
  const detail = shape.micro ? "" : label(cx, cy + (shape.lines.length - 1) * 9 + 15, room.id,
    shape.compact ? "room-number compact" : "room-number");
  return `<g role="button" tabindex="0" data-room="${room.id}" aria-pressed="${selected === room.id}"
    aria-label="${room.name}, ${room.id}${blocked.has(room.id) ? ", unavailable" : ""}" class="${classes.join(" ")}">
    <title>${room.name} · ${room.id}</title>${polygon(shape.points, "space")}${names}${detail}</g>`;
}

// Repeated classroom bays run along the long south corridor on both floors.
function southWing(floor) {
  const second = floor === 2;
  const top = second ? 623 : 607;
  const bottom = second ? 730 : 706;
  const row = second ? 765 : 744;
  const base = second ? 868 : 843;
  const northPairs = second ? [[373,473,576],[672,774,876],[972,1073,1175]] :
    [[365,465,566],[658,758,857],[949,1048,1148]];
  const blocks = northPairs.map(([left, middle, right], i) =>
    rect(left, top, middle - left, bottom - top) +
    rect(middle, top, right - middle, bottom - top) +
    label((left + middle) / 2, (top + bottom) / 2, (floor * 100 + 1 + i * 2) + "C", "bay-code") +
    label((middle + right) / 2, (top + bottom) / 2, (floor * 100 + 2 + i * 2) + "C", "bay-code") +
    door(left + 8, bottom) + door(right - 20, bottom)).join("");
  const southRows = second ? [[271,340,407,474,541,635],[675,741,808,873],[910,1007,1074,1140,1205,1277]] :
    [[268,336,401,466,531,623],[659,725,791,855],[894,986,1050,1115,1180,1247]];
  const printedCodes = [[120,119,118,117,116],[115,114,113],second ? [112,211,210,209,208] : [112,111,110,109,108]];
  const south = southRows.map((rowXs, group) => rowXs.slice(1).map((right, i) => {
    const left = rowXs[i];
    const bLeft = group === 2 && i === 0 ? left - 10 : left;
    const bRight = group === 0 && i === rowXs.length - 2 ? right + 11 : right;
    return polygon(`${left},${row} ${right},${row} ${bRight},${base} ${bLeft},${base}`) +
      label((left + right) / 2, (row + base) / 2, printedCodes[group][i] + "C", "bay-code") +
      door(left + 23, row, 180, 13) + line(bLeft + 8, base - 5, bRight - 7, base - 5, "glass");
  }).join("")).join("");
  const stairsA = second ? 582 : 571, stairsB = second ? 932 : 904;
  return blocks + south + stairs(stairsA, top + 10, 27, bottom - top - 10) +
    stairs(stairsB, top + 10, 27, bottom - top - 10) +
    rect(second ? 271 : 269, top, second ? 101 : 92, bottom - top, "service") +
    rect(second ? 1177 : 1151, top, 58, bottom - top, "service") +
    label(180 + (second ? 136 : 134), (bottom + top) / 2, "WC", "utility") +
    label(second ? 1206 : 1180, (bottom + top) / 2, "WC", "utility") +
    label(second ? 771 : 760, (bottom + row) / 2, "CLASSROOM CORRIDOR", "corridor");
}

function northEast(second) {
  if (second) return [
    rect(970,145,71,116), rect(1041,145,101,86), rect(1142,160,62,71,"service"),
    rect(1204,160,100,65), rect(970,261,71,101), rect(1205,261,72,100),
    rect(970,363,103,66), rect(1073,363,102,66), rect(1205,365,72,64),
    polygon("872,280 931,280 927,362 919,362 919,428 872,428","service"),
    stairs(1224,230,47,24,true), label(1124,296,"Elementary wing"), label(1124,317,"Multipurpose area","utility"),
    label(1173,193,"WC","utility"), door(1052,363,180), door(1090,363,180), door(1204,334,90)
  ].join("");
  return [
    rect(949,140,98,80), rect(1048,117,70,115), rect(1118,147,60,85,"service"),
    rect(1178,117,70,96), rect(919,220,109,69), rect(919,289,109,63),
    rect(1179,254,99,98), rect(955,353,72,65), rect(1027,374,68,44),
    rect(1147,353,101,65), stairs(1192,238,37,12,true),
    label(1100,286,"Elementary wing"), label(1100,308,"Multipurpose area","utility"),
    label(1149,188,"WC","utility"), door(1027,246,90), door(1076,374,180), door(955,376,90)
  ].join("");
}

function levelOne() {
  const footprint = "41,123 188,123 188,153 258,153 258,116 567,148 567,254 666,254 666,86 856,86 856,254 916,254 916,218 947,218 947,139 1045,139 1045,115 1251,115 1251,252 1280,252 1280,360 1250,360 1250,452 1248,605 1286,605 1286,805 1250,805 1250,849 883,849 894,744 856,744 856,849 659,849 659,744 623,744 634,849 266,849 266,647 204,647 183,859 54,859 54,643 78,643 78,418 41,418";
  return polygon(footprint, "envelope") +
    polygon("44,126 177,126 177,251 170,251 170,354 147,354 147,386 104,386 104,354 170,354 170,416 44,416") +
    rect(178,153,38,80,"service") + stairs(181,194,31,37) + rect(178,233,38,111,"service") +
    rect(104,355,43,31,"service") + label(112,245,"Reception") +
    polygon("269,189 565,189 565,350 562,350 562,417 269,417","landmark-fill") +
    label(415,303,"Cafeteria","major") + rect(566,255,101,162,"service") +
    rect(589,257,77,89) + label(623,300,"Service","utility") + label(607,388,"WC","utility") +
    northEast(false) + label(123,540,"Main lobby") +
    stairs(183,481,33,97) + stairs(177,656,16,26,true) +
    polygon("1038,474 1210,492 1210,607 1076,607 1076,586 1027,581","landmark-fill") +
    stairs(1104,551,39,31,true) + southWing(1) +
    label(677,505,"MAIN WALKWAY","corridor") +
    door(376,189) + door(534,189) + door(278,189) + door(183,645,180);
}

function levelTwo() {
  const footprint = "39,127 189,127 189,159 218,159 218,358 269,358 269,156 580,156 580,263 673,263 673,82 830,82 830,92 873,92 873,263 935,263 935,227 969,227 969,144 1066,144 1066,120 1278,120 1278,157 1308,157 1308,460 1274,460 1274,623 1315,623 1315,828 1277,828 1277,873 907,873 911,765 875,765 875,873 674,873 674,765 634,765 647,873 269,873 269,665 211,665 211,868 179,868 179,883 52,883 52,797 39,797";
  const voids = [
    "268,467 568,467 568,484 620,488 635,625 268,625",
    "649,467 913,467 897,625 665,625",
    "941,487 975,485 975,467 1237,467 1237,625 925,625"
  ];
  return polygon(footprint, "envelope") +
    polygon("44,131 142,131 142,164 177,164 177,263 44,263") +
    rect(144,131,39,30,"service") + label(109,206,"School office","utility") +
    rect(44,265,133,198) + label(110,361,"Administration","utility") +
    rect(177,361,88,69,"service") + stairs(181,172,28,64) +
    rect(272,363,123,66) + label(334,397,"Book room","utility") +
    rect(453,363,123,66) + label(515,393,"Science stores","utility") +
    rect(579,278,42,150,"service") + label(601,365,"WC","utility") + stairs(637,293,22,60) +
    northEast(true) + polygon("44,632 171,632 171,663 208,663 208,869 177,869 177,879 53,879 53,790 44,790") +
    label(128,755,"Faculty office","utility") + stairs(180,493,39,104) +
    voids.map((v,i)=>polygon(v,"void") +
      (i === 0 ? line(269,467,635,625,"void-cross")+line(269,625,614,491,"void-cross") :
        i === 1 ? line(649,467,897,625,"void-cross")+line(665,625,913,467,"void-cross") :
          line(975,468,1237,625,"void-cross")+line(925,625,1237,467,"void-cross"))).join("") +
    polygon("1061,488 1160,499 1160,541 1238,548 1238,624 1105,624 1105,602 1049,598","landmark-fill") +
    stairs(1129,567,39,33,true) + southWing(2) +
    label(767,450,"UPPER WALKWAY","corridor") +
    line(578,871,579,897,"detail") + line(579,897,671,886,"detail") +
    line(671,886,673,871,"detail") + line(875,871,875,891,"detail") +
    line(875,891,935,896,"detail") + line(935,896,937,872,"detail");
}

const entryDoors = {
  1: [[669,345,90,12],[736,323,90,12],[748,190,0,14],[777,229,90,14],[793,363,90,12],[86,645,180,15]],
  2: [[144,551,90,13],[144,520,90,11],[95,465,180,12],[395,276,90,13],[395,250,90,11],[413,232,0,13],[454,244,270,13],[454,293,270,13],[756,428,0,15],[791,428,0,15]]
};

const mapStyle = `
  .campus-map{display:block;width:100%;height:auto;overflow:visible;isolation:isolate}
  .campus-map text{font-family:Inter,"Helvetica Neue",Arial,sans-serif;pointer-events:none;user-select:none}
  .campus-map .envelope{fill:#fcfdfb;stroke:#728982;stroke-width:4.5;stroke-linejoin:round}
  .campus-map .context{fill:#eaf0ec;stroke:#879b93;stroke-width:2.5;stroke-linejoin:round}
  .campus-map .landmark-fill{fill:#f0f4ef;stroke:#96a79d;stroke-width:2.3;stroke-linejoin:round}
  .campus-map .service,.campus-map .stairwell{fill:#e2e8e3;stroke:#91a298;stroke-width:2.3}
  .campus-map .detail,.campus-map .glass{fill:none;stroke:#a1b0a6;stroke-width:1.7}
  .campus-map .glass{stroke:#b2bdb6;stroke-width:2}
  .campus-map .void{fill:#f7f9f5;stroke:#bdc9c0;stroke-width:1.7}
  .campus-map .void-cross{fill:none;stroke:#d4ddd4;stroke-width:1.6}
  .campus-map .landmark,.campus-map .major{font-size:17px;fill:#62746b;font-weight:600}
  .campus-map .major{font-size:22px}
  .campus-map .utility{font-size:13.5px;fill:#65766b;font-weight:550}
  .campus-map .bay-code{font-size:13px;letter-spacing:0.7px;fill:#718378;font-weight:550}
  .campus-map .corridor{font-size:13px;letter-spacing:2px;fill:#829086;font-weight:650}
  .campus-map .map-room{cursor:pointer;outline:none}
  .campus-map .map-room .space{fill:#c2e9d6;stroke:#427d66;stroke-width:3;stroke-linejoin:round}
  .campus-map .map-room .room-title{font-size:17px;fill:#174d3c;font-weight:700}
  .campus-map .map-room .room-title.compact{font-size:13px}
  .campus-map .map-room .room-title.micro{font-size:22px}
  .campus-map .map-room .room-number{font-size:13.5px;font-weight:650;letter-spacing:1.2px;fill:#396853}
  .campus-map .map-room .room-number.compact{font-size:10px}
  .campus-map .map-room.booked .space{fill:#e3ddd2;stroke:#968879}
  .campus-map .map-room.booked text{fill:#654e37}
  .campus-map .map-room:hover .space{stroke:#0a5f47;stroke-width:5;fill:#a1ddc3}
  .campus-map .map-room.selected .space{fill:#087a5c;stroke:#07553e;stroke-width:4.5}
  .campus-map .map-room.selected text{fill:white}
  .campus-map .map-room:focus-visible .space{stroke:#172f76;stroke-width:7;stroke-dasharray:8 3}
  .campus-map .door{pointer-events:none}
  .campus-map .opening{fill:none;stroke:#fbfdf9;stroke-width:3}
  .campus-map .swing{fill:none;stroke:#799a86;stroke-width:1.4}
`;
export function renderMap(floor, { selected = "", unavailable = [] } = {}) {
  const level = Number(floor) === 2 ? 2 : 1;
  const blocked = new Set(unavailable);
  return `<svg xmlns="http://www.w3.org/2000/svg" class="campus-map" viewBox="13 53 1324 866"
    role="group" aria-label="PAS floor ${level} room selection">
    <style>${mapStyle}</style>
    <g aria-hidden="true">${level === 1 ? levelOne() : levelTwo()}</g>
    ${rooms.filter(room => room.floor === level).map(room => interactiveRoom(room, selected, blocked)).join("")}
    <g aria-hidden="true" pointer-events="none">${entryDoors[level].map(args => door(...args)).join("")}</g>
  </svg>`;
}
