/*
 * Weftwise — turns an elementary cellular automaton into a woven cloth.
 * No dependencies. Works in the browser (window.Weftwise) and Node (CommonJS).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Weftwise = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const VERSION = '2.4.0';

  const PALETTES = Object.freeze({
    indigo: Object.freeze({
      name: 'Indigo & Saffron',
      bg: '#101722',
      warp: '#4f80b8',
      weft: '#e2a64a',
      ink: '#efe7d4'
    }),
    moss: Object.freeze({
      name: 'Moss & Clay',
      bg: '#141811',
      warp: '#7e9a58',
      weft: '#cc7651',
      ink: '#eee7d4'
    }),
    dusk: Object.freeze({
      name: 'Dusk & Coral',
      bg: '#17121d',
      warp: '#9070b5',
      weft: '#ed8273',
      ink: '#f2e5da'
    }),
    bone: Object.freeze({
      name: 'Bone & Slate',
      bg: '#171918',
      warp: '#d6cfbf',
      weft: '#5b6763',
      ink: '#e7e1d3'
    })
  });

  /*
   * Ground weaves. Each base function returns 1 where the warp is on top and
   * 0 where the weft is on top in the unflipped cloth. A lit automaton cell
   * flips the ground crossing, so the pattern is always read as a deviation
   * from the underlying structure.
   */
  const WEAVES = Object.freeze({
    plain: Object.freeze({
      key: 'plain',
      name: 'Plain',
      note: 'over one, under one',
      base: function (x, y) { return (x + y) & 1; }
    }),
    twill: Object.freeze({
      key: 'twill',
      name: 'Twill 2/2',
      note: 'two over, two under; floats climb to the left',
      base: function (x, y) { return ((x + y) % 4) >= 2 ? 1 : 0; }
    }),
    'twill-reverse': Object.freeze({
      key: 'twill-reverse',
      name: 'Reverse twill',
      note: 'two over, two under; floats climb to the right',
      base: function (x, y) { return ((((x - y) % 4) + 4) % 4) >= 2 ? 1 : 0; }
    }),
    basket: Object.freeze({
      key: 'basket',
      name: 'Basket 2×2',
      note: 'two-by-two hopsack blocks',
      base: function (x, y) { return ((x >> 1) + (y >> 1)) & 1; }
    })
  });

  const BOUNDARIES = Object.freeze({
    wrap: Object.freeze({
      key: 'wrap',
      name: 'Wrap',
      note: 'toroidal: the far edge feeds the near edge',
      desc: 'wrap-around (toroidal) boundary'
    }),
    void: Object.freeze({
      key: 'void',
      name: 'Void',
      note: 'open margins: cells beyond the edge read as zero',
      desc: 'void (zero) boundary'
    }),
    mirror: Object.freeze({
      key: 'mirror',
      name: 'Mirror',
      note: 'reflected margins: the cloth bounces back from its edges',
      desc: 'mirrored boundary'
    })
  });

  /*
   * The sixteen length-8 cyclic de Bruijn rows for 3-cell neighbourhoods:
   * every one of the eight 3-bit patterns 000..111 appears exactly once
   * around the ring. They are the 8 rotations of 00010111 and 00011101,
   * which are mirror images, so the optimal seed is unique up to rotation
   * and reflection. Any row containing all eight patterns works equally well;
   * 8 cells is the shortest possible. See README "Minimum identifying cloth".
   */
  const DE_BRUIJN_SEEDS = Object.freeze([
    '00010111', '00101110', '01011100', '01110001',
    '10001011', '10111000', '11000101', '11100010',
    '00011101', '00111010', '01000111', '01110100',
    '10001110', '10100011', '11010001', '11101000'
  ]);

  /*
   * Minimal probe table: for every rule and every cloth edge, the smallest
   * cloth (fewest crossings) that names that one rule with certainty, stored
   * as "width,height,seed". Every entry is a witness: its transitions expose
   * all eight neighbourhoods. No smaller rectangle works for that rule and
   * edge (proved by exhaustive search over the candidate shapes 4x3, 5x3, 3x5
   * and 8x2; see `probeCloth` and the test suite).
   */
  const PROBE_SEEDS = Object.freeze({
    wrap: Object.freeze([
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111",  // 0–3
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111", 
      "4,3,0001",  // 4–7
      "4,3,0111", 
      "4,3,0111", 
      "4,3,0111", 
      "4,3,0111",  // 8–11
      "4,3,0111", 
      "4,3,0111", 
      "4,3,0111", 
      "4,3,0001",  // 12–15
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111", 
      "4,3,0001",  // 16–19
      "8,2,00010111", 
      "4,3,0001", 
      "4,3,0001", 
      "8,2,00010111",  // 20–23
      "4,3,0111", 
      "4,3,0111", 
      "4,3,0111", 
      "4,3,0001",  // 24–27
      "4,3,0111", 
      "4,3,0001", 
      "4,3,0001", 
      "4,3,0111",  // 28–31
      "4,3,0111", 
      "4,3,0111", 
      "4,3,0111", 
      "4,3,0111",  // 32–35
      "4,3,0111", 
      "4,3,0111", 
      "4,3,0111", 
      "4,3,0001",  // 36–39
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111",  // 40–43
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111", 
      "4,3,0001",  // 44–47
      "4,3,0111", 
      "4,3,0111", 
      "4,3,0111", 
      "4,3,0001",  // 48–51
      "4,3,0111", 
      "4,3,0001", 
      "4,3,0001", 
      "4,3,0111",  // 52–55
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111", 
      "4,3,0001",  // 56–59
      "8,2,00010111", 
      "4,3,0001", 
      "4,3,0001", 
      "8,2,00010111",  // 60–63
      "4,3,0111", 
      "4,3,0111", 
      "4,3,0111", 
      "4,3,0111",  // 64–67
      "4,3,0111", 
      "4,3,0111", 
      "4,3,0111", 
      "4,3,0001",  // 68–71
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111",  // 72–75
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111", 
      "4,3,0001",  // 76–79
      "4,3,0111", 
      "4,3,0111", 
      "4,3,0111", 
      "4,3,0001",  // 80–83
      "4,3,0111", 
      "4,3,0001", 
      "4,3,0001", 
      "4,3,0111",  // 84–87
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111", 
      "4,3,0001",  // 88–91
      "8,2,00010111", 
      "4,3,0001", 
      "4,3,0001", 
      "8,2,00010111",  // 92–95
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111",  // 96–99
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111", 
      "4,3,0001",  // 100–103
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111",  // 104–107
      "8,2,00010111", 
      "8,2,00010111", 
      "3,5,001", 
      "4,3,0001",  // 108–111
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111", 
      "4,3,0001",  // 112–115
      "8,2,00010111", 
      "4,3,0001", 
      "4,3,0001", 
      "8,2,00010111",  // 116–119
      "8,2,00010111", 
      "8,2,00010111", 
      "3,5,001", 
      "4,3,0001",  // 120–123
      "3,5,001", 
      "4,3,0001", 
      "4,3,0001", 
      "8,2,00010111",  // 124–127
      "4,3,0111", 
      "4,3,0111", 
      "4,3,0111", 
      "4,3,0111",  // 128–131
      "4,3,0111", 
      "4,3,0111", 
      "4,3,0111", 
      "4,3,0001",  // 132–135
      "8,2,00010111", 
      "3,5,011", 
      "8,2,00010111", 
      "8,2,00010111",  // 136–139
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111", 
      "4,3,0001",  // 140–143
      "4,3,0111", 
      "4,3,0111", 
      "4,3,0111", 
      "4,3,0001",  // 144–147
      "4,3,0111", 
      "4,3,0001", 
      "4,3,0001", 
      "4,3,0111",  // 148–151
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111", 
      "4,3,0001",  // 152–155
      "8,2,00010111", 
      "4,3,0001", 
      "4,3,0001", 
      "8,2,00010111",  // 156–159
      "8,2,00010111", 
      "3,5,011", 
      "8,2,00010111", 
      "8,2,00010111",  // 160–163
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111", 
      "4,3,0001",  // 164–167
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111",  // 168–171
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111", 
      "4,3,0001",  // 172–175
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111", 
      "4,3,0001",  // 176–179
      "8,2,00010111", 
      "4,3,0001", 
      "4,3,0001", 
      "8,2,00010111",  // 180–183
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111", 
      "4,3,0001",  // 184–187
      "8,2,00010111", 
      "4,3,0001", 
      "4,3,0001", 
      "8,2,00010111",  // 188–191
      "8,2,00010111", 
      "3,5,011", 
      "8,2,00010111", 
      "8,2,00010111",  // 192–195
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111", 
      "4,3,0001",  // 196–199
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111",  // 200–203
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111", 
      "4,3,0001",  // 204–207
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111", 
      "4,3,0001",  // 208–211
      "8,2,00010111", 
      "4,3,0001", 
      "4,3,0001", 
      "8,2,00010111",  // 212–215
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111", 
      "4,3,0001",  // 216–219
      "8,2,00010111", 
      "4,3,0001", 
      "4,3,0001", 
      "8,2,00010111",  // 220–223
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111",  // 224–227
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111", 
      "4,3,0001",  // 228–231
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111",  // 232–235
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111", 
      "4,3,0001",  // 236–239
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111", 
      "4,3,0001",  // 240–243
      "8,2,00010111", 
      "4,3,0001", 
      "4,3,0001", 
      "8,2,00010111",  // 244–247
      "8,2,00010111", 
      "8,2,00010111", 
      "8,2,00010111", 
      "4,3,0001",  // 248–251
      "8,2,00010111", 
      "4,3,0001", 
      "4,3,0001", 
      "8,2,00010111" // 252–255
    ]),
    void: Object.freeze([
      "8,2,00101110", 
      "8,2,00101110", 
      "8,2,00101110", 
      "8,2,00101110",  // 0–3
      "8,2,00101110", 
      "8,2,00101110", 
      "8,2,00101110", 
      "5,3,00100",  // 4–7
      "5,3,10111", 
      "5,3,00111", 
      "5,3,10111", 
      "5,3,10111",  // 8–11
      "5,3,11101", 
      "5,3,00111", 
      "5,3,11101", 
      "5,3,00100",  // 12–15
      "8,2,00101110", 
      "8,2,00101110", 
      "8,2,00101110", 
      "5,3,00010",  // 16–19
      "8,2,00101110", 
      "5,3,00100", 
      "8,2,00101110", 
      "8,2,00101110",  // 20–23
      "5,3,10111", 
      "5,3,00111", 
      "5,3,10111", 
      "5,3,00010",  // 24–27
      "5,3,11101", 
      "5,3,00100", 
      "5,3,11101", 
      "5,3,00110",  // 28–31
      "5,3,10111", 
      "5,3,10111", 
      "5,3,10111", 
      "5,3,10111",  // 32–35
      "8,2,00101110", 
      "8,2,00101110", 
      "5,3,01011", 
      "5,3,00100",  // 36–39
      "5,3,10111", 
      "5,3,00111", 
      "5,3,10111", 
      "5,3,10111",  // 40–43
      "8,2,00101110", 
      "5,3,00111", 
      "8,2,00101110", 
      "5,3,00100",  // 44–47
      "5,3,10111", 
      "5,3,10111", 
      "5,3,10111", 
      "5,3,00010",  // 48–51
      "5,3,11010", 
      "5,3,00100", 
      "5,3,01011", 
      "5,3,01011",  // 52–55
      "5,3,10111", 
      "5,3,00111", 
      "5,3,10111", 
      "5,3,00010",  // 56–59
      "8,2,00101110", 
      "5,3,00100", 
      "8,2,00101110", 
      "5,3,00110",  // 60–63
      "5,3,11101", 
      "5,3,11100", 
      "5,3,11101", 
      "5,3,11100",  // 64–67
      "5,3,10111", 
      "5,3,10111", 
      "5,3,10111", 
      "5,3,00100",  // 68–71
      "8,2,00101110", 
      "3,5,010", 
      "5,3,01101", 
      "5,3,01100",  // 72–75
      "8,2,00101110", 
      "8,2,00101110", 
      "8,2,00101110", 
      "5,3,00100",  // 76–79
      "5,3,11101", 
      "5,3,11101", 
      "5,3,11101", 
      "5,3,00010",  // 80–83
      "5,3,10111", 
      "5,3,00100", 
      "5,3,10111", 
      "5,3,01100",  // 84–87
      "5,3,10110", 
      "5,3,00110", 
      "5,3,01101", 
      "5,3,00010",  // 88–91
      "8,2,00101110", 
      "5,3,00100", 
      "8,2,00101110", 
      "8,2,00101110",  // 92–95
      "5,3,11101", 
      "5,3,11100", 
      "5,3,11101", 
      "5,3,11100",  // 96–99
      "8,2,00101110", 
      "5,3,11100", 
      "8,2,00101110", 
      "5,3,00100",  // 100–103
      "3,5,111", 
      "3,5,000", 
      "3,5,111", 
      "5,3,01100",  // 104–107
      "8,2,00101110", 
      "8,2,00101110", 
      "8,2,00101110", 
      "5,3,00100",  // 108–111
      "5,3,11101", 
      "5,3,11101", 
      "5,3,11101", 
      "5,3,00010",  // 112–115
      "8,2,00101110", 
      "5,3,00100", 
      "8,2,00101110", 
      "5,3,01100",  // 116–119
      "3,5,111", 
      "5,3,00110", 
      "8,2,00101110", 
      "5,3,00010",  // 120–123
      "8,2,00101110", 
      "5,3,00100", 
      "8,2,00101110", 
      "8,2,00101110",  // 124–127
      "5,3,10111", 
      "5,3,10111", 
      "5,3,00111", 
      "5,3,00111",  // 128–131
      "8,2,00101110", 
      "8,2,00101110", 
      "5,3,00111", 
      "5,3,00100",  // 132–135
      "5,3,10111", 
      "5,3,00111", 
      "5,3,10111", 
      "5,3,10111",  // 136–139
      "8,2,00101110", 
      "5,3,00111", 
      "8,2,00101110", 
      "5,3,00100",  // 140–143
      "5,3,01110", 
      "5,3,01110", 
      "5,3,00111", 
      "5,3,00010",  // 144–147
      "5,3,01110", 
      "5,3,00100", 
      "5,3,00111", 
      "5,3,00111",  // 148–151
      "5,3,10111", 
      "5,3,00111", 
      "5,3,10111", 
      "5,3,00010",  // 152–155
      "8,2,00101110", 
      "5,3,00100", 
      "8,2,00101110", 
      "5,3,00110",  // 156–159
      "8,2,00101110", 
      "3,5,101", 
      "5,3,00111", 
      "5,3,00111",  // 160–163
      "8,2,00101110", 
      "3,5,001", 
      "5,3,00111", 
      "5,3,00100",  // 164–167
      "8,2,00101110", 
      "5,3,00111", 
      "8,2,00101110", 
      "8,2,00101110",  // 168–171
      "8,2,00101110", 
      "5,3,00111", 
      "8,2,00101110", 
      "5,3,00100",  // 172–175
      "5,3,01110", 
      "5,3,01110", 
      "5,3,00111", 
      "5,3,00010",  // 176–179
      "5,3,01110", 
      "5,3,00100", 
      "5,3,00111", 
      "5,3,00111",  // 180–183
      "8,2,00101110", 
      "5,3,00111", 
      "8,2,00101110", 
      "5,3,00010",  // 184–187
      "8,2,00101110", 
      "5,3,00100", 
      "8,2,00101110", 
      "5,3,00110",  // 188–191
      "5,3,11101", 
      "5,3,11100", 
      "5,3,11101", 
      "5,3,11100",  // 192–195
      "8,2,00101110", 
      "5,3,11100", 
      "8,2,00101110", 
      "5,3,00100",  // 196–199
      "8,2,00101110", 
      "8,2,00101110", 
      "5,3,01101", 
      "5,3,01100",  // 200–203
      "8,2,00101110", 
      "8,2,00101110", 
      "8,2,00101110", 
      "5,3,00100",  // 204–207
      "5,3,11101", 
      "5,3,11101", 
      "5,3,11101", 
      "5,3,00010",  // 208–211
      "8,2,00101110", 
      "5,3,00100", 
      "8,2,00101110", 
      "5,3,01100",  // 212–215
      "5,3,10110", 
      "5,3,00110", 
      "5,3,01101", 
      "5,3,00010",  // 216–219
      "8,2,00101110", 
      "5,3,00100", 
      "8,2,00101110", 
      "8,2,00101110",  // 220–223
      "8,2,00101110", 
      "5,3,11100", 
      "8,2,00101110", 
      "5,3,11100",  // 224–227
      "8,2,00101110", 
      "5,3,11100", 
      "8,2,00101110", 
      "5,3,00100",  // 228–231
      "8,2,00101110", 
      "3,5,101", 
      "8,2,00101110", 
      "5,3,01100",  // 232–235
      "8,2,00101110", 
      "8,2,00101110", 
      "8,2,00101110", 
      "5,3,00100",  // 236–239
      "8,2,00101110", 
      "8,2,00101110", 
      "8,2,00101110", 
      "5,3,00010",  // 240–243
      "8,2,00101110", 
      "5,3,00100", 
      "8,2,00101110", 
      "5,3,01100",  // 244–247
      "8,2,00101110", 
      "5,3,00110", 
      "8,2,00101110", 
      "5,3,00010",  // 248–251
      "8,2,00101110", 
      "5,3,00100", 
      "8,2,00101110", 
      "8,2,00101110" // 252–255
    ]),
    mirror: Object.freeze([
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001",  // 0–3
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001",  // 4–7
      "8,2,01110001", 
      "8,2,01110001", 
      "5,3,10011", 
      "5,3,10011",  // 8–11
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001",  // 12–15
      "8,2,01110001", 
      "8,2,01110001", 
      "5,3,10011", 
      "5,3,00100",  // 16–19
      "8,2,01110001", 
      "8,2,01110001", 
      "5,3,00100", 
      "8,2,01110001",  // 20–23
      "8,2,01110001", 
      "8,2,01110001", 
      "5,3,11001", 
      "5,3,00100",  // 24–27
      "8,2,01110001", 
      "8,2,01110001", 
      "5,3,00100", 
      "8,2,01110001",  // 28–31
      "5,3,01110", 
      "5,3,01110", 
      "5,3,01110", 
      "5,3,00110",  // 32–35
      "5,3,01110", 
      "5,3,01110", 
      "5,3,01110", 
      "5,3,00110",  // 36–39
      "8,2,01110001", 
      "5,3,01100", 
      "5,3,10011", 
      "5,3,01100",  // 40–43
      "8,2,01110001", 
      "5,3,01100", 
      "8,2,01110001", 
      "5,3,01100",  // 44–47
      "5,3,01110", 
      "5,3,01100", 
      "5,3,01110", 
      "5,3,00100",  // 48–51
      "5,3,01110", 
      "5,3,01100", 
      "5,3,00100", 
      "5,3,00110",  // 52–55
      "8,2,01110001", 
      "3,5,001", 
      "5,3,11001", 
      "5,3,00100",  // 56–59
      "8,2,01110001", 
      "8,2,01110001", 
      "5,3,00100", 
      "8,2,01110001",  // 60–63
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001",  // 64–67
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001",  // 68–71
      "8,2,01110001", 
      "8,2,01110001", 
      "5,3,10011", 
      "5,3,10011",  // 72–75
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001",  // 76–79
      "5,3,11001", 
      "5,3,11001", 
      "5,3,10011", 
      "5,3,00100",  // 80–83
      "8,2,01110001", 
      "8,2,01110001", 
      "5,3,00100", 
      "8,2,01110001",  // 84–87
      "5,3,11001", 
      "5,3,11001", 
      "8,2,01110001", 
      "5,3,00100",  // 88–91
      "8,2,01110001", 
      "8,2,01110001", 
      "5,3,00100", 
      "8,2,01110001",  // 92–95
      "8,2,01110001", 
      "5,3,00110", 
      "8,2,01110001", 
      "3,5,001",  // 96–99
      "8,2,01110001", 
      "5,3,00110", 
      "8,2,01110001", 
      "8,2,01110001",  // 100–103
      "8,2,01110001", 
      "8,2,01110001", 
      "5,3,10011", 
      "5,3,10011",  // 104–107
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001",  // 108–111
      "5,3,11001", 
      "5,3,00110", 
      "5,3,10011", 
      "5,3,00100",  // 112–115
      "8,2,01110001", 
      "5,3,00110", 
      "5,3,00100", 
      "8,2,01110001",  // 116–119
      "5,3,11001", 
      "5,3,11001", 
      "8,2,01110001", 
      "5,3,00100",  // 120–123
      "8,2,01110001", 
      "8,2,01110001", 
      "5,3,00100", 
      "8,2,01110001",  // 124–127
      "5,3,01110", 
      "5,3,01110", 
      "5,3,01110", 
      "5,3,01110",  // 128–131
      "5,3,01110", 
      "5,3,01110", 
      "5,3,01110", 
      "5,3,01110",  // 132–135
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001",  // 136–139
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001",  // 140–143
      "5,3,01110", 
      "5,3,01110", 
      "5,3,01110", 
      "5,3,00100",  // 144–147
      "5,3,01110", 
      "5,3,01110", 
      "5,3,00100", 
      "5,3,01110",  // 148–151
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001", 
      "5,3,00100",  // 152–155
      "8,2,01110001", 
      "8,2,01110001", 
      "5,3,00100", 
      "8,2,01110001",  // 156–159
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001", 
      "5,3,00110",  // 160–163
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001", 
      "5,3,00110",  // 164–167
      "8,2,01110001", 
      "5,3,01100", 
      "8,2,01110001", 
      "5,3,01100",  // 168–171
      "8,2,01110001", 
      "5,3,01100", 
      "8,2,01110001", 
      "5,3,01100",  // 172–175
      "8,2,01110001", 
      "5,3,01100", 
      "8,2,01110001", 
      "5,3,00100",  // 176–179
      "8,2,01110001", 
      "5,3,01100", 
      "5,3,00100", 
      "5,3,00110",  // 180–183
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001", 
      "5,3,00100",  // 184–187
      "8,2,01110001", 
      "8,2,01110001", 
      "5,3,00100", 
      "8,2,01110001",  // 188–191
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001",  // 192–195
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001",  // 196–199
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001",  // 200–203
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001",  // 204–207
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001", 
      "5,3,00100",  // 208–211
      "8,2,01110001", 
      "8,2,01110001", 
      "5,3,00100", 
      "8,2,01110001",  // 212–215
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001", 
      "5,3,00100",  // 216–219
      "8,2,01110001", 
      "8,2,01110001", 
      "5,3,00100", 
      "8,2,01110001",  // 220–223
      "8,2,01110001", 
      "5,3,00110", 
      "8,2,01110001", 
      "8,2,01110001",  // 224–227
      "8,2,01110001", 
      "5,3,00110", 
      "8,2,01110001", 
      "8,2,01110001",  // 228–231
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001",  // 232–235
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001",  // 236–239
      "8,2,01110001", 
      "5,3,00110", 
      "8,2,01110001", 
      "5,3,00100",  // 240–243
      "8,2,01110001", 
      "5,3,00110", 
      "5,3,00100", 
      "8,2,01110001",  // 244–247
      "8,2,01110001", 
      "8,2,01110001", 
      "8,2,01110001", 
      "5,3,00100",  // 248–251
      "8,2,01110001", 
      "8,2,01110001", 
      "5,3,00100", 
      "8,2,01110001" // 252–255
    ])
  });

  function assertRule(rule) {
    if (!Number.isInteger(rule) || rule < 0 || rule > 255) {
      throw new RangeError('rule must be an integer from 0 to 255');
    }
  }

  function assertPositiveInt(value, name) {
    if (!Number.isInteger(value) || value < 1) {
      throw new RangeError(name + ' must be a positive integer');
    }
  }

  function assertWeave(key) {
    const weave = WEAVES[key];
    if (!weave) throw new Error('Unknown weave: ' + key);
    return weave;
  }

  function assertBoundary(key) {
    const boundary = BOUNDARIES[key];
    if (!boundary) throw new Error('Unknown boundary: ' + key);
    return boundary;
  }

  function assertPalette(key) {
    const palette = PALETTES[key];
    if (!palette) throw new Error('Unknown palette: ' + key);
    return palette;
  }

  function formatRuleBits(rule) {
    assertRule(rule);
    return rule.toString(2).padStart(8, '0');
  }

  function mulberry32(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function seedRow(mode, width, seed) {
    const row = new Uint8Array(width);
    if (mode === 'dot') {
      row[Math.floor(width / 2)] = 1;
    } else if (mode === 'stripes') {
      for (let x = 0; x < width; x += 2) row[x] = 1;
    } else if (mode === 'noise') {
      const rng = mulberry32(seed);
      let lit = false;
      for (let x = 0; x < width; x++) {
        if (rng() < 0.48) {
          row[x] = 1;
          lit = true;
        }
      }
      if (!lit) row[Math.floor(width / 2)] = 1;
    } else if (mode === 'debruijn') {
      // Tile the canonical order-3 de Bruijn cycle; 8 cells already contain
      // every 3-cell neighbourhood, so any width >= 8 is universally identifying.
      const pattern = '00010111';
      for (let x = 0; x < width; x++) row[x] = pattern[x % 8] === '1' ? 1 : 0;
    } else {
      throw new Error('Unknown seed mode: ' + mode);
    }
    return row;
  }

  // The cell just outside the cloth, for the mirrored boundary.
  function ghostCell(row, index) {
    const width = row.length;
    if (width === 1) return row[0] ? 1 : 0;
    if (index < 0) return row[1] ? 1 : 0;
    return row[width - 2] ? 1 : 0;
  }

  /*
   * One row of an elementary cellular automaton.
   * boundary: 'wrap' (default, toroidal), 'void' (zero outside) or 'mirror'.
   */
  function stepRow(row, rule, boundary) {
    assertRule(rule);
    const edge = boundary === undefined ? 'wrap' : boundary;
    assertBoundary(edge);
    const width = row.length;
    const next = new Uint8Array(width);
    for (let x = 0; x < width; x++) {
      let left;
      let right;
      if (edge === 'wrap') {
        left = row[(x - 1 + width) % width] ? 1 : 0;
        right = row[(x + 1) % width] ? 1 : 0;
      } else if (edge === 'void') {
        left = x > 0 && row[x - 1] ? 1 : 0;
        right = x < width - 1 && row[x + 1] ? 1 : 0;
      } else {
        left = x > 0 ? (row[x - 1] ? 1 : 0) : ghostCell(row, -1);
        right = x < width - 1 ? (row[x + 1] ? 1 : 0) : ghostCell(row, width);
      }
      const centre = row[x] ? 1 : 0;
      next[x] = (rule >> ((left << 2) | (centre << 1) | right)) & 1;
    }
    return next;
  }

  // Accept a binary string or a row of 0/1 values for the coverage helpers.
  function normalizeRow(row, name) {
    let bits;
    if (typeof row === 'string') {
      if (!/^[01]+$/.test(row)) {
        throw new TypeError(name + ' must be a non-empty binary string or a row of 0/1 values');
      }
      bits = new Uint8Array(row.length);
      for (let i = 0; i < row.length; i++) bits[i] = row[i] === '1' ? 1 : 0;
      return bits;
    }
    if (row && (Array.isArray(row) || ArrayBuffer.isView(row)) && row.length > 0) {
      bits = new Uint8Array(row.length);
      for (let i = 0; i < row.length; i++) {
        if (row[i] !== 0 && row[i] !== 1) {
          throw new TypeError(name + ' must hold only 0 or 1 values');
        }
        bits[i] = row[i];
      }
      return bits;
    }
    throw new TypeError(name + ' must be a non-empty binary string or a row of 0/1 values');
  }

  // The 3-bit neighbourhood index around one cell of a row.
  function neighbourhoodAt(row, x, boundary) {
    const width = row.length;
    const centre = row[x] ? 1 : 0;
    let left;
    let right;
    if (boundary === 'wrap') {
      left = row[(x - 1 + width) % width] ? 1 : 0;
      right = row[(x + 1) % width] ? 1 : 0;
    } else if (boundary === 'void') {
      left = x > 0 && row[x - 1] ? 1 : 0;
      right = x < width - 1 && row[x + 1] ? 1 : 0;
    } else {
      left = x > 0 ? (row[x - 1] ? 1 : 0) : ghostCell(row, -1);
      right = x < width - 1 ? (row[x + 1] ? 1 : 0) : ghostCell(row, width);
    }
    return (left << 2) | (centre << 1) | right;
  }

  /*
   * Which of the eight 3-cell neighbourhoods a single row exposes, under a
   * given boundary. The returned `seen` and `missing` arrays hold indices
   * 0..7 (index = 4*left + 2*centre + right). A row is universally identifying
   * across all 256 rules exactly when `complete` is true: then even before
   * the first step it contains every input the rule can ever be asked about.
   */
  function seedCoverage(row, boundary) {
    const bits = normalizeRow(row, 'row');
    const edge = boundary === undefined ? 'wrap' : boundary;
    assertBoundary(edge);
    let mask = 0;
    for (let x = 0; x < bits.length; x++) {
      mask |= 1 << neighbourhoodAt(bits, x, edge);
    }
    const seen = [];
    const missing = [];
    for (let i = 0; i < 8; i++) {
      if (mask & (1 << i)) seen.push(i);
      else missing.push(i);
    }
    return { mask: mask, seen: seen, missing: missing, complete: mask === 255 };
  }

  /*
   * The sixteen shortest optimal seeds that still work when the cloth edge is
   * fixed to `boundary` (wrap: all 16; void: 4; mirror: 2). Every returned row
   * exposes all eight neighbourhoods in a single 8-cell seed, so a cloth only
   * 8 wide and 2 rows tall identifies every elementary rule.
   */
  function minimalLoomSeeds(boundary) {
    const edge = boundary === undefined ? 'wrap' : boundary;
    assertBoundary(edge);
    return DE_BRUIJN_SEEDS.filter(function (seed) {
      return seedCoverage(seed, edge).complete;
    });
  }

  /*
   * The smallest cloth that names this one rule with certainty, under a given
   * cloth edge. Returns a ready-to-weave cloth record (plain ground) of the
   * fewest crossings that still expose all eight 3-cell neighbourhoods. The
   * shape is one of 4 x 3 (12 crossings), 5 x 3 or 3 x 5 (15), or 8 x 2 (16).
   */
  function probeCloth(rule, boundary) {
    assertRule(rule);
    const edge = boundary === undefined ? 'wrap' : boundary;
    assertBoundary(edge);
    const entry = PROBE_SEEDS[edge][rule].split(',');
    const width = Number(entry[0]);
    const height = Number(entry[1]);
    const seed = entry[2];
    const rows = [Uint8Array.from(seed, function (ch) { return ch === '1' ? 1 : 0; })];
    for (let y = 1; y < height; y++) rows.push(stepRow(rows[y - 1], rule, edge));
    return {
      width: width,
      height: height,
      rule: rule,
      seedMode: 'probe',
      seed: seed,
      weave: 'plain',
      boundary: edge,
      rows: rows
    };
  }

  /*
   * How many rows tall a cloth must be (minimum 2) before the seed row's
   * evolution under `rule` has exposed all eight neighbourhoods, which is
   * exactly when the rule becomes uniquely identifiable. Returns null if the
   * trajectory closes into a cycle before seeing them all (or hits the row cap).
   */
  function identificationRows(row, rule, options) {
    const bits = normalizeRow(row, 'row');
    assertRule(rule);
    const opts = options || {};
    const edge = opts.boundary === undefined ? 'wrap' : opts.boundary;
    assertBoundary(edge);
    const width = bits.length;
    const defaultCap = width <= 12 ? (1 << width) + 2 : 512;
    const maxRows = opts.maxRows === undefined ? defaultCap : opts.maxRows;
    if (!Number.isInteger(maxRows) || maxRows < 2) {
      throw new RangeError('maxRows must be an integer of at least 2');
    }
    let current = Uint8Array.from(bits);
    const seenStates = new Set();
    let mask = 0;
    for (let h = 2; h <= maxRows; h++) {
      const key = current.join('');
      if (seenStates.has(key)) return null;
      seenStates.add(key);
      for (let x = 0; x < width; x++) {
        mask |= 1 << neighbourhoodAt(current, x, edge);
      }
      if (mask === 255) return h;
      current = stepRow(current, rule, edge);
    }
    return null;
  }

  function generateCloth(options) {
    const opts = options || {};
    const width = opts.width === undefined ? 81 : opts.width;
    const height = opts.height === undefined ? 51 : opts.height;
    const rule = opts.rule === undefined ? 30 : opts.rule;
    const seedMode = opts.seedMode || 'dot';
    const seed = opts.seed === undefined ? 1 : opts.seed;
    const boundary = opts.boundary === undefined ? 'wrap' : opts.boundary;
    const weave = opts.weave === undefined ? 'plain' : opts.weave;

    assertPositiveInt(width, 'width');
    assertPositiveInt(height, 'height');
    assertRule(rule);
    assertBoundary(boundary);
    assertWeave(weave);

    const rows = [];
    let row = seedRow(seedMode, width, seed);
    for (let y = 0; y < height; y++) {
      rows.push(row);
      row = stepRow(row, rule, boundary);
    }

    return { width, height, rule, seedMode, seed, boundary, weave, rows };
  }

  /*
   * Each automaton cell flips the ground weave:
   * 1 = warp (vertical) is on top, 0 = weft (horizontal) is on top.
   */
  function weaveMatrix(cloth, weaveKey) {
    const key = weaveKey === undefined ? (cloth.weave || 'plain') : weaveKey;
    const ground = assertWeave(key);
    const weave = [];
    for (let y = 0; y < cloth.height; y++) {
      const out = new Uint8Array(cloth.width);
      for (let x = 0; x < cloth.width; x++) {
        const flipped = cloth.rows[y][x] ? 1 : 0;
        out[x] = (ground.base(x, y) ? 1 : 0) ^ flipped;
      }
      weave.push(out);
    }
    return weave;
  }

  /*
   * The inverse of weaveMatrix: read the crossings of a finished cloth back
   * into the automaton cells that produced them. rows[y][x] is the crossing
   * XOR the ground, so an untouched ground reads as an all-zero cloth.
   */
  function rowsFromWeave(matrix, weaveKey) {
    const key = weaveKey === undefined ? 'plain' : weaveKey;
    const ground = assertWeave(key);
    if (!Array.isArray(matrix) || matrix.length < 1) {
      throw new RangeError('matrix must hold at least one row of crossings');
    }
    const width = matrix[0] ? matrix[0].length : 0;
    if (width < 1) throw new RangeError('matrix rows must hold at least one crossing');
    const rows = [];
    for (let y = 0; y < matrix.length; y++) {
      const src = matrix[y];
      if (!src || src.length !== width) {
        throw new RangeError('matrix rows must all be ' + width + ' crossings wide');
      }
      const out = new Uint8Array(width);
      for (let x = 0; x < width; x++) {
        out[x] = (src[x] ? 1 : 0) ^ (ground.base(x, y) ? 1 : 0);
      }
      rows.push(out);
    }
    return rows;
  }

  function assertCloth(cloth) {
    if (!cloth || typeof cloth !== 'object') throw new TypeError('cloth is required');
    assertPositiveInt(cloth.width, 'width');
    assertPositiveInt(cloth.height, 'height');
    if (!Array.isArray(cloth.rows) || cloth.rows.length !== cloth.height) {
      throw new RangeError('cloth.rows must hold exactly ' + cloth.height + ' rows');
    }
    for (let y = 0; y < cloth.height; y++) {
      const row = cloth.rows[y];
      if (!row || row.length !== cloth.width) {
        throw new RangeError('row ' + y + ' must hold exactly ' + cloth.width + ' cells');
      }
    }
  }

  function edgeFor(cloth, options) {
    const edge = options && options.boundary !== undefined
      ? options.boundary
      : (cloth.boundary || 'wrap');
    assertBoundary(edge);
    return edge;
  }

  /*
   * One pass over every adjacent row pair: for each 3-cell neighbourhood
   * 0..7, how often is it followed by a 0 and how often by a 1? Everything
   * that scores or reads a cloth runs from this eight-bucket histogram.
   */
  function tallyVotes(cloth, boundary) {
    const width = cloth.width;
    const height = cloth.height;
    const zeros = new Uint32Array(8);
    const ones = new Uint32Array(8);
    for (let y = 0; y < height - 1; y++) {
      const cur = cloth.rows[y];
      const nxt = cloth.rows[y + 1];
      for (let x = 0; x < width; x++) {
        const idx = neighbourhoodAt(cur, x, boundary);
        if (nxt[x]) ones[idx] += 1;
        else zeros[idx] += 1;
      }
    }
    return { zeros: zeros, ones: ones, transitions: (height - 1) * width };
  }

  /*
   * Turn the histogram into a per-neighbourhood verdict. A neighbourhood is
   * `decided` when one output outnumbers the other, `tied` when the two
   * outputs occur equally often, and `absent` when it never occurred. A
   * decided neighbourhood is also `contested` when the minority is non-zero
   * (the cloth shows both outputs there, as damage does). The rule that
   * maximises agreement takes the majority bit wherever there is a strict
   * one and either bit otherwise, so the tying family has exactly
   * 2^undecided members, where undecided = tied + absent. `baseRule` sets the
   * undecided bits to 0 (the lowest-numbered rule in the tying family).
   */
  function votesFromTally(tally) {
    const votes = [];
    let decided = 0;
    let tied = 0;
    let absent = 0;
    let contested = 0;
    let matches = 0;
    let baseRule = 0;
    for (let idx = 0; idx < 8; idx++) {
      const z = tally.zeros[idx];
      const o = tally.ones[idx];
      matches += Math.max(z, o);
      let state;
      let bit = null;
      if (z + o === 0) {
        state = 'absent';
        absent += 1;
      } else if (z === o) {
        state = 'tied';
        tied += 1;
      } else {
        state = 'decided';
        bit = o > z ? 1 : 0;
        decided += 1;
        if (Math.min(z, o) > 0) contested += 1;
        if (bit) baseRule |= 1 << idx;
      }
      votes.push({
        index: idx,
        pattern: idx.toString(2).padStart(3, '0'),
        zeros: z,
        ones: o,
        minority: Math.min(z, o),
        state: state,
        bit: bit
      });
    }
    const undecided = tied + absent;
    return {
      votes: votes,
      decided: decided,
      contested: contested,
      tied: tied,
      absent: absent,
      undecided: undecided,
      fits: Math.pow(2, undecided),
      baseRule: baseRule,
      matches: matches,
      total: tally.transitions,
      score: matches / tally.transitions
    };
  }

  function rankRules(tally) {
    const zeros = tally.zeros;
    const ones = tally.ones;
    const results = [];
    for (let rule = 0; rule < 256; rule++) {
      let matches = 0;
      for (let idx = 0; idx < 8; idx++) {
        matches += (rule >> idx) & 1 ? ones[idx] : zeros[idx];
      }
      results.push({
        rule: rule,
        matches: matches,
        total: tally.transitions,
        score: matches / tally.transitions
      });
    }
    results.sort(function (a, b) {
      return b.matches - a.matches || a.rule - b.rule;
    });
    return results;
  }

  /*
   * Which elementary rule explains this cloth? Every rule is scored against
   * every transition in it: for each pair of adjacent rows, the neighbourhood
   * of each cell in the upper row is packed once into a 3-bit index and
   * tallied against the cell below it. All 256 rules are then scored from
   * that eight-bucket histogram, so a full inference costs one pass over the
   * cloth plus 256 × 8 lookups — cheap enough to re-run on every stroke.
   *
   * Returns all 256 results, best first (ties broken by the lower rule
   * number): { rule, matches, total, score } where score is the fraction of
   * transitions the rule predicts correctly.
   */
  function inferRules(cloth, options) {
    assertCloth(cloth);
    const opts = options || {};
    const height = cloth.height;
    if (height < 2) throw new RangeError('cannot infer a rule from a cloth shorter than two rows');
    const boundary = edgeFor(cloth, opts);
    const limit = opts.limit === undefined ? 256 : opts.limit;
    if (!Number.isInteger(limit) || limit < 1 || limit > 256) {
      throw new RangeError('limit must be an integer from 1 to 256');
    }
    const results = rankRules(tallyVotes(cloth, boundary));
    return limit === 256 ? results : results.slice(0, limit);
  }

  /*
   * What a cloth actually says about its rule, bit by bit. Each of the eight
   * 3-cell neighbourhoods is `decided` (one output outnumbers the other),
   * `tied` (the outputs occur equally often) or `absent` (never occurred).
   * A decided neighbourhood is `contested` when some transitions dissent from
   * the majority — which is what wear and painting produce. Whatever the
   * cloth's condition,
   *
   *   fits = 2 ^ undecided,   undecided = tied + absent,
   *
   * because every undecided neighbourhood may keep either output bit without
   * losing a single match. For an undamaged cloth tied = contested = 0 and
   * this is the familiar fits = 2^(8 - k).
   */
  function ruleVotes(cloth, options) {
    assertCloth(cloth);
    if (cloth.height < 2) throw new RangeError('cannot read rule bits from a cloth shorter than two rows');
    return votesFromTally(tallyVotes(cloth, edgeFor(cloth, options || {})));
  }

  /*
   * A short reading of one cloth: how much of it is lit, how many of the 256
   * rules explain it equally well, and how the eight rule bits stand (decided,
   * contested, absent). The atlas annotates every tile with this, and the
   * number of perfect fits is the honest measure of how much a cloth can say
   * about its own rule — a quiet cloth names nothing. The full 256-rule
   * ranking is always scored, whatever `limit` asks for, so the tie count can
   * never be truncated by the caller's slice.
   */
  function clothProfile(cloth, options) {
    assertCloth(cloth);
    const width = cloth.width;
    const height = cloth.height;
    const total = width * height;
    let lit = 0;
    for (let y = 0; y < height; y++) {
      const row = cloth.rows[y];
      for (let x = 0; x < width; x++) if (row[x]) lit += 1;
    }
    const edge = edgeFor(cloth, options || {});
    const tally = tallyVotes(cloth, edge);
    const results = rankRules(tally);
    const top = results[0];
    let fits = 0;
    for (let i = 0; i < results.length && results[i].matches === top.matches; i++) fits += 1;
    const summary = votesFromTally(tally);
    return {
      rule: cloth.rule,
      lit: lit,
      total: total,
      density: lit / total,
      top: top.rule,
      score: top.score,
      fits: fits,
      silent: fits > 1,
      neighbourhoods: 8 - summary.absent,
      decided: summary.decided,
      contested: summary.contested,
      tied: summary.tied,
      absent: summary.absent,
      undecided: summary.undecided
    };
  }

  function fx(n) {
    return Number(n.toFixed(2));
  }

  /*
   * One crossing, drawn around the origin. The two tiles are emitted once in
   * <defs> and stamped with <use> for every cell, which keeps the export small.
   */
  function tileMarkup(warpOver, m, palette) {
    const under = warpOver ? palette.weft : palette.warp;
    const top = warpOver ? palette.warp : palette.weft;
    const threadRect = function (x, y, w, h, fill, opacity) {
      return '<rect x="' + fx(x) + '" y="' + fx(y) + '" width="' + fx(w) + '" height="' + fx(h) +
        '" rx="' + fx(m.radius) + '" fill="' + fill + '"' + (opacity ? ' opacity="' + opacity + '"' : '') + '/>';
    };
    const hiW = warpOver ? m.hiThick : m.cell - m.hiInset * 2;
    const hiH = warpOver ? m.cell - m.hiInset * 2 : m.hiThick;
    const hiX = warpOver ? m.inset + m.thread * 0.28 : m.hiInset;
    const hiY = warpOver ? m.hiInset : m.inset + m.thread * 0.28;
    const hi = '<rect x="' + fx(hiX) + '" y="' + fx(hiY) + '" width="' + fx(hiW) + '" height="' + fx(hiH) +
      '" rx="' + fx(m.hiThick / 2) + '" fill="#ffffff" opacity="0.2"/>';
    if (warpOver) {
      return threadRect(0, m.inset, m.cell, m.thread, under, 0.42) +
        threadRect(m.inset, 0, m.thread, m.cell, top, 0) + hi;
    }
    return threadRect(m.inset, 0, m.thread, m.cell, under, 0.42) +
      threadRect(0, m.inset, m.cell, m.thread, top, 0) + hi;
  }

  function renderSVG(cloth, options) {
    const opts = options || {};
    const palette = assertPalette(opts.palette || 'indigo');

    const cell = opts.cell === undefined ? 12 : opts.cell;
    if (typeof cell !== 'number' || !isFinite(cell) || cell < 4 || cell > 64) {
      throw new RangeError('cell must be a number from 4 to 64');
    }
    const pad = opts.padding === undefined ? Math.max(12, Math.round(cell * 1.5)) : opts.padding;
    if (typeof pad !== 'number' || !isFinite(pad) || pad < 0) {
      throw new RangeError('padding must be a non-negative number');
    }

    const weaveKey = cloth.weave || 'plain';
    const weaveInfo = assertWeave(weaveKey);
    const boundaryKey = cloth.boundary || 'wrap';
    const boundaryInfo = assertBoundary(boundaryKey);
    const weave = weaveMatrix(cloth, weaveKey);

    const clothW = cloth.width * cell;
    const clothH = cloth.height * cell;
    const widthPx = pad * 2 + clothW;
    const heightPx = pad * 2 + clothH;

    const metrics = {
      cell: cell,
      thread: cell * 0.5,
      inset: cell * 0.25,
      radius: cell * 0.18,
      hiThick: Math.max(0.8, cell * 0.5 * 0.15),
      hiInset: Math.max(1.5, cell * 0.16)
    };

    const parts = [];
    parts.push(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + fx(widthPx) + ' ' + fx(heightPx) +
      '" width="' + fx(widthPx) + '" height="' + fx(heightPx) + '" role="img" aria-labelledby="weftwise-title weftwise-desc">'
    );
    parts.push('<title id="weftwise-title">Weftwise cloth — rule ' + cloth.rule + ', ' + weaveInfo.name + '</title>');
    parts.push(
      '<desc id="weftwise-desc">A ' + cloth.width + ' by ' + cloth.height +
      ' cell cloth in ' + weaveInfo.name + ' weave on a ' + boundaryInfo.desc +
      ', generated from elementary cellular automaton rule ' + cloth.rule +
      ' with a ' + cloth.seedMode + ' seed.</desc>'
    );
    parts.push(
      '<defs>' +
      '<g id="ww-warp">' + tileMarkup(true, metrics, palette) + '</g>' +
      '<g id="ww-weft">' + tileMarkup(false, metrics, palette) + '</g>' +
      '</defs>'
    );
    parts.push('<rect width="' + fx(widthPx) + '" height="' + fx(heightPx) + '" rx="10" fill="' + palette.bg + '"/>');

    for (let y = 0; y < cloth.height; y++) {
      const y0 = pad + y * cell;
      let line = '';
      for (let x = 0; x < cloth.width; x++) {
        line += '<use href="#ww-' + (weave[y][x] === 1 ? 'warp' : 'weft') +
          '" x="' + fx(pad + x * cell) + '" y="' + fx(y0) + '"/>';
      }
      parts.push(line);
    }

    parts.push(
      '<rect x="' + fx(pad - 5) + '" y="' + fx(pad - 5) + '" width="' + fx(clothW + 10) +
      '" height="' + fx(clothH + 10) + '" rx="5" fill="none" stroke="' + palette.ink +
      '" stroke-opacity="0.28" stroke-width="1"/>'
    );
    parts.push('</svg>');
    return parts.join('\n');
  }

  function hexToRgb(hex) {
    const h = String(hex).replace('#', '');
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16)
    ].join(',');
  }

  /*
   * WIF 1.1 liftplan draft. A plain loom cannot flip single crossings, so the
   * cloth is written as a Jacquard-style liftplan: one shaft per warp end,
   * threaded straight (1..N), zero treadles. Each [LIFTPLAN] row lists the
   * shafts raised on that pick, i.e. the warp ends that come to the surface.
   */
  function renderWIF(cloth, options) {
    const opts = options || {};
    const palette = assertPalette(opts.palette || 'indigo');
    const date = opts.date === undefined ? new Date().toISOString().slice(0, 10) : String(opts.date);
    const weaveKey = cloth.weave || 'plain';
    const weaveInfo = assertWeave(weaveKey);
    const boundaryKey = cloth.boundary || 'wrap';
    const boundaryInfo = assertBoundary(boundaryKey);
    const weave = weaveMatrix(cloth, weaveKey);
    const W = cloth.width;
    const H = cloth.height;

    const lines = [];
    const section = function (name, rows) {
      lines.push('');
      lines.push('[' + name + ']');
      for (let i = 0; i < rows.length; i++) lines.push(rows[i]);
    };

    lines.push('[WIF]');
    lines.push('Version=1.1');
    lines.push('Date=' + date);
    lines.push('Developers=Weftwise');
    lines.push('Source Program=Weftwise');
    lines.push('Source Version=' + VERSION);

    section('CONTENTS', [
      'WEAVING=1', 'WARP=1', 'WEFT=1', 'COLOR TABLE=1', 'COLOR PALETTE=1',
      'THREADING=1', 'LIFTPLAN=1', 'WARP COLORS=1', 'WEFT COLORS=1', 'TEXT=1', 'NOTES=1'
    ]);
    section('WEAVING', ['Rising Shed=1', 'Shafts=' + W, 'Treadles=0']);
    section('WARP', ['Threads=' + W, 'Units=Inches', 'Color=1', 'Spacing=0.125', 'Thickness=0.0625']);
    section('WEFT', ['Threads=' + H, 'Units=Inches', 'Color=2', 'Spacing=0.125', 'Thickness=0.0625']);
    section('COLOR TABLE', ['1=' + hexToRgb(palette.warp), '2=' + hexToRgb(palette.weft)]);
    section('COLOR PALETTE', ['Form=RGB', 'Range=0,255']);

    const threading = [];
    for (let x = 1; x <= W; x++) threading.push(x + '=' + x);
    section('THREADING', threading);

    const liftplan = [];
    for (let y = 0; y < H; y++) {
      const raised = [];
      for (let x = 0; x < W; x++) if (weave[y][x] === 1) raised.push(String(x + 1));
      liftplan.push((y + 1) + '=' + raised.join(','));
    }
    section('LIFTPLAN', liftplan);

    const warpColors = [];
    for (let x = 1; x <= W; x++) warpColors.push(x + '=1');
    section('WARP COLORS', warpColors);

    const weftColors = [];
    for (let y = 1; y <= H; y++) weftColors.push(y + '=2');
    section('WEFT COLORS', weftColors);

    section('TEXT', [
      'Title=Weftwise cloth - rule ' + cloth.rule + ', ' + weaveInfo.name + ', ' + boundaryInfo.name + ' edge',
      'Author=Weftwise'
    ]);
    section('NOTES', [
      '1=Generated by Weftwise ' + VERSION + ' from elementary cellular automaton rule ' + cloth.rule + '.',
      '2=Ground weave: ' + weaveInfo.name + ' (' + weaveInfo.note + '); boundary: ' + boundaryInfo.desc + '.',
      '3=Liftplan: one shaft per warp end, threaded straight 1-' + W + '. Threading is a straight draw for reference only.',
      '4=Each LIFTPLAN row lists the shafts raised on that pick. Rising Shed=1.'
    ]);

    return lines.join('\n') + '\n';
  }

  /*
   * Continuous thread path SVG rendering.
   * Each warp end is one full-height <path>; each weft pick is one <path>
   * whose subpaths cover only the runs where the weft rides on top
   * (weaveMatrix === 0). Painting the weft segments over the warps occludes
   * the warp exactly where the weft passes over, and leaves it showing
   * where the weft dives under — so the automaton genuinely appears through
   * the crossings, with one element per thread (width + height paths) and
   * no per-cell stamps. Consecutive over-crossings merge into one run, so
   * long floats cost a single short subpath instead of a stamp per cell.
   * Trade-off vs. the stamped tiles: no per-cell highlight or dimmed
   * under-thread, in exchange for a much smaller file.
   */
  function renderSVGThreaded(cloth, options) {
    const opts = options || {};
    const palette = assertPalette(opts.palette || 'indigo');
    const cell = opts.cell === undefined ? 12 : opts.cell;
    if (typeof cell !== 'number' || !isFinite(cell) || cell < 4 || cell > 64) {
      throw new RangeError('cell must be a number from 4 to 64');
    }
    const pad = opts.padding === undefined ? Math.max(12, Math.round(cell * 1.5)) : opts.padding;
    if (typeof pad !== 'number' || !isFinite(pad) || pad < 0) {
      throw new RangeError('padding must be a non-negative number');
    }
    const boundaryKey = cloth.boundary || 'wrap';
    const boundaryInfo = assertBoundary(boundaryKey);
    const weaveInfo = assertWeave(cloth.weave || 'plain');
    const weave = weaveMatrix(cloth, cloth.weave || 'plain');
    const thread = cell * 0.5;

    const clothW = cloth.width * cell;
    const clothH = cloth.height * cell;
    const totalW = pad * 2 + clothW;
    const totalH = pad * 2 + clothH;

    const parts = [];
    parts.push(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + fx(totalW) + ' ' + fx(totalH) +
      '" width="' + fx(totalW) + '" height="' + fx(totalH) + '" role="img" aria-labelledby="weftwise-title weftwise-desc">'
    );
    parts.push('<title id="weftwise-title">Weftwise threaded cloth — rule ' + cloth.rule + ', ' + weaveInfo.name + '</title>');
    parts.push(
      '<desc id="weftwise-desc">A ' + cloth.width + ' by ' + cloth.height +
      ' cell cloth in ' + weaveInfo.name + ' weave on a ' + boundaryInfo.desc +
      ', generated from elementary cellular automaton rule ' + cloth.rule +
      ' with a ' + cloth.seedMode + ' seed. Continuous warp paths with weft segments ' +
      'painted only where the weft is on top.</desc>'
    );
    parts.push('<rect width="' + fx(totalW) + '" height="' + fx(totalH) + '" rx="10" fill="' + palette.bg + '"/>');

    // Warp ends first: one unbroken vertical path per column.
    for (let x = 0; x < cloth.width; x++) {
      const cx = pad + x * cell + cell / 2;
      parts.push(
        '<path d="M ' + fx(cx) + ' ' + fx(pad) + ' L ' + fx(cx) + ' ' + fx(pad + clothH) +
        '" fill="none" stroke="' + palette.warp + '" stroke-width="' + fx(thread) + '"/>'
      );
    }

    // Weft picks: one path per row, subpaths merged over each run of
    // consecutive weft-on-top cells. Rows with no weft on top are omitted.
    for (let y = 0; y < cloth.height; y++) {
      const cy = pad + y * cell + cell / 2;
      let d = '';
      let runStart = -1;
      for (let x = 0; x <= cloth.width; x++) {
        const onTop = x < cloth.width && weave[y][x] === 0;
        if (onTop && runStart === -1) runStart = x;
        if (!onTop && runStart !== -1) {
          d += 'M ' + fx(pad + runStart * cell) + ' ' + fx(cy) +
            ' L ' + fx(pad + x * cell) + ' ' + fx(cy) + ' ';
          runStart = -1;
        }
      }
      if (d) {
        parts.push(
          '<path d="' + d.trim() + '" fill="none" stroke="' + palette.weft +
          '" stroke-width="' + fx(thread) + '"/>'
        );
      }
    }

    parts.push(
      '<rect x="' + fx(pad - 5) + '" y="' + fx(pad - 5) + '" width="' + fx(clothW + 10) +
      '" height="' + fx(clothH + 10) + '" rx="5" fill="none" stroke="' + palette.ink +
      '" stroke-opacity="0.28" stroke-width="1"/>'
    );
    parts.push('</svg>');
    return parts.join('\n');
  }

  return {
    VERSION: VERSION,
    PALETTES: PALETTES,
    WEAVES: WEAVES,
    BOUNDARIES: BOUNDARIES,
    formatRuleBits: formatRuleBits,
    stepRow: stepRow,
    seedRow: seedRow,
    generateCloth: generateCloth,
    weaveMatrix: weaveMatrix,
    rowsFromWeave: rowsFromWeave,
    inferRules: inferRules,
    clothProfile: clothProfile,
    ruleVotes: ruleVotes,
    seedCoverage: seedCoverage,
    identificationRows: identificationRows,
    minimalLoomSeeds: minimalLoomSeeds,
    probeCloth: probeCloth,
    DE_BRUIJN_SEEDS: DE_BRUIJN_SEEDS,
    renderSVG: renderSVG,
    renderSVGThreaded: renderSVGThreaded,
    renderWIF: renderWIF
  };
});
