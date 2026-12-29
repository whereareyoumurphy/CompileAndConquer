// Candidate arenas: walls and replenishment spots.
const w = (x, y, width, height) => ({ x, y, width, height });
const blocks = [w(250, 250, 100, 100), w(650, 250, 100, 100), w(250, 650, 100, 100), w(650, 650, 100, 100)];
const halves = (gap, thick = 20) => [w(600 - thick / 2, 0, thick, (800 - gap) / 2), w(600 - thick / 2, (800 + gap) / 2, thick, (800 - gap) / 2)];
const four = [[500, 200], [500, 800], [200, 500], [800, 500]], diag = [[250, 250], [750, 250], [250, 750], [750, 750]], middle = [500, 500];
const sq = (n, at) => [at, 1000 - at].flatMap((x) => [at, 1000 - at].map((y) => w(x - n / 2, y - n / 2, n, n)));
const O = (name, spots, walls = []) => ({ name, width: 1000, height: 1000, walls, spots }), V = (name, spots, gap = 200) => ({ name, width: 1200, height: 800, walls: halves(gap), spots });
const rooms = [[200, 200], [200, 600], [1000, 200], [1000, 600]];
export default {
  "field none": O("Open field", []), "field sides": O("Open field", four), "field diagonal": O("Open field", diag), "field five": O("Open field", [...diag, middle]), "field sides+mid": O("Open field", [...four, middle]),
  "pillars none": O("Pillars", [], blocks), "pillars sides": O("Pillars", four, blocks), "pillars lanes": O("Pillars", [[500, 300], [500, 700], [300, 500], [700, 500]], blocks), "pillars lanes+mid": O("Pillars", [[500, 300], [500, 700], [300, 500], [700, 500], middle], blocks), "pillars sides+mid": O("Pillars", [...four, middle], blocks),
  "P80 blocks": O("Pillars", [...four, middle], sq(80, 300)), "P60 blocks": O("Pillars", [...four, middle], sq(60, 300)), "Pwide 100 at 250": O("Pillars", [...four, middle], sq(100, 250)), "Pclose 60 at 350": O("Pillars", [...four, middle], sq(60, 350)),
  "divide none": V("Divide", []), "divide rooms": V("Divide", rooms), "divide rooms+gap": V("Divide", [...rooms, [600, 400]]), "divide near gap": V("Divide", [[400, 400], [800, 400], [600, 400]]), "divide 300 rooms+gap": V("Divide", [...rooms, [600, 400]], 300), "divide 400 rooms+gap": V("Divide", [...rooms, [600, 400]], 400),
};
