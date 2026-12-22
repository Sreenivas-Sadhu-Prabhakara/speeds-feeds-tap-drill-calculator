/* Every published figure this tool uses, in one place, each with the table it came from.
   Speeds are in SFM and feeds in inches, as printed. Nothing here is filled in from memory:
   where a source has no row, the entry is missing and the tool says so. */
(function (root) {
  "use strict";

  var SOURCES = {
    army: {
      name: "US Army TC 9-524, Fundamentals of Machine Tools (October 1996)",
      url: "https://archive.org/download/MManuals/UsArmyMachinistFundamentals-machineTools1996.pdf"
    },
    harveyMill2: {
      name: "Harvey Tool speeds and feeds, miniature square end mills, 1.5x length of cut, 2 flutes (SF_740800, February 2023)",
      url: "https://harveyperformance.widen.net/content/5ghzgdabwy/pdf/SF_740800.pdf"
    },
    harveyMill3: {
      name: "Harvey Tool speeds and feeds, miniature square end mills, 1.5x length of cut, 3 flutes (SF_823000, July 2019)",
      url: "https://harveyperformance.widen.net/content/7gi3w53t9n/pdf/SF_823000.pdf"
    },
    harveyMill4: {
      name: "Harvey Tool speeds and feeds, miniature square end mills, 1.5x length of cut, 4 flutes (SF_740700, February 2023)",
      url: "https://harveyperformance.widen.net/content/iioelw3y9m/pdf/SF_740700.pdf"
    },
    harveyDrill: {
      name: "Harvey Tool speeds and feeds, miniature drills (SF_20000, February 2025)",
      url: "https://harveyperformance.widen.net/content/ss7jrgaq3k/pdf/SF_20000.pdf"
    },
    lms: {
      name: "LittleMachineShop.com, Cutting Speeds, turning table (read 22 December 2026)",
      url: "https://littlemachineshop.com/pages/cutting-speeds"
    },
    ames: {
      name: "AmesWeb, Metric Internal Thread Dimensions Chart, class 6H to ASME B1.13M (read 22 December 2026)",
      url: "https://amesweb.info/Screws/metric-internal-thread-dimensions-chart.aspx"
    },
    newman: {
      name: "Newman Tools, Tap Drill Sizes, metric coarse (read 22 December 2026)",
      url: "https://www.newmantools.com/tapdrill.htm"
    }
  };

  var STEEL_CHIP = [0.001, 0.004, "Table 8-3, end mills, alloy steel column"];
  var NO_STAINLESS_FEED = "The manual's stainless row gives a coarser feed for finishing (0.020 in) than for roughing (0.010 in). That looks like a misprint, so this tool does not use it.";

  /* hss.turn / drill / mill: [low SFM, high SFM, table row]. turnFeed: [finishing, roughing, row] in/rev.
     insert: carbide turning SFM. hv: solid carbide, SFM for end mill and drill plus the chip load row letter. */
  var MATERIALS = [
    { id: "low", name: "Low-carbon (mild) steel, AISI 1008 to 1026", hardness: true,
      hss: { turn: [80, 100, "Table 7-2, low-carbon steel"], turnFeed: [0.012, 0.025, "Table 7-3, low-carbon steel"],
        drill: [80, 110, "Table 4-2, steel, low carbon"], drillFeed: true,
        rough: [50, 85, "Table 8-1, end milling, steel, soft"], finish: [45, 100, "Table 8-1, end milling, steel, soft"], chip: STEEL_CHIP },
      insert: [800, 885, "plain carbon steels 1006 to 1026"],
      hv: { mill: 600, drill: 240, row: "D" } },
    { id: "medium", name: "Medium-carbon steel, AISI 1030 to 1055 (EN8, EN9)", hardness: true,
      hss: { turn: [60, 80, "Table 7-2, medium-carbon steel"], turnFeed: [0.012, 0.015, "Table 7-3, medium-carbon steel"],
        drill: [70, 80, "Table 4-2, steel, medium carbon"], drillFeed: true,
        rough: [25, 50, "Table 8-1, end milling, steel, hard"], finish: [25, 70, "Table 8-1, end milling, steel, hard"], chip: STEEL_CHIP },
      insert: [670, 970, "plain carbon steels 1027 to 1052"],
      hv: { mill: 200, drill: 150, row: "E" } },
    { id: "alloy", name: "Alloy steel, AISI 41xx, 43xx (EN19, EN24)", hardness: true,
      note: "EN24T bar is sold already hardened, about 248 to 302 HB, so it can fall in either of the first two hardness choices. Check the certificate.",
      hss: { drill: [50, 70, "Table 4-2, steel, alloy"], drillFeed: true,
        drillHard: [20, 30, "Table 4-2, steel, alloy 300 to 400 Brinell"],
        rough: [25, 50, "Table 8-1, end milling, steel, hard"], finish: [25, 70, "Table 8-1, end milling, steel, hard"], chip: STEEL_CHIP },
      hv: { mill: 200, drill: 150, row: "E" } },
    { id: "tool", name: "Tool steel, W and O series (W1, O1)", hardness: true,
      hss: { turn: [35, 40, "Table 7-2, high-carbon steel"], turnFeed: [0.005, 0.012, "Table 7-3, high-carbon steel"],
        drill: [50, 60, "Table 4-2, steel, high carbon 1.2c"], drillFeed: true,
        rough: [40, 60, "Table 9-1, end milling, tool steel"], finish: [40, 60, "Table 9-1, end milling, tool steel"], chip: STEEL_CHIP },
      insert: [590, 590, "water and oil hardening tool steel"],
      hv: { mill: 200, drill: 125, row: "E", hard: { mill: 100, drill: 100, row: "G" } } },
    { id: "toolD", name: "Tool steel, D and H series (D2, H13)", hardness: true,
      hss: {}, hv: { mill: 150, drill: 90, row: "F", hard: { mill: 90, drill: 75, row: "H" } } },
    { id: "ssFree", name: "Stainless, free-machining (303, 416)", hardness: true,
      hss: { turn: [40, 50, "Table 7-2, stainless steel"], turnFeedWhy: NO_STAINLESS_FEED,
        drill: [30, 80, "Table 4-2, steel, stainless, free machining"], drillFeed: true,
        rough: [20, 40, "Table 9-1, end milling, steel, stainless"], finish: [20, 40, "Table 9-1, end milling, steel, stainless"] },
      hv: { mill: 450, drill: 180, row: "D" } },
    { id: "ss304", name: "Stainless, austenitic (304, 304L, 321)", hardness: true,
      hss: { turn: [40, 50, "Table 7-2, stainless steel"], turnFeedWhy: NO_STAINLESS_FEED,
        drill: [30, 40, "Table 9-1, drilling, steel, stainless"], drillFeed: true,
        rough: [20, 40, "Table 9-1, end milling, steel, stainless"], finish: [20, 40, "Table 9-1, end milling, steel, stainless"] },
      insert: [570, 570, "stainless steels (austenitic)"],
      hv: { mill: 200, drill: 150, row: "E", hard: { mill: 100, drill: 100, row: "G" } } },
    { id: "ssPH", name: "Stainless, 17-4 PH, 431, 440C", hardness: true,
      hss: {}, hv: { mill: 150, drill: 125, row: "F", hard: { mill: 90, drill: 90, row: "H" } } },
    { id: "iron", name: "Grey cast iron, medium hardness",
      hss: { turn: [50, 80, "Table 7-2, cast iron"], turnFeed: [0.003, 0.020, "Table 7-3, cast iron"],
        drill: [70, 100, "Table 4-2, cast iron, medium"], drillFeed: true,
        rough: [35, 65, "Table 8-1, end milling, cast iron (soft and medium)"], finish: [30, 80, "Table 8-1, end milling, cast iron (soft and medium)"],
        chip: [0.002, 0.008, "Table 8-3, end mills, cast iron column"] },
      insert: [410, 410, "cast iron, ASTM class 20 to 40"] },
    { id: "al", name: "Aluminium, wrought (6061, 6082, 7075)",
      hss: { turn: [200, 300, "Table 7-2, aluminum and its alloys"], turnFeed: [0.003, 0.020, "Table 7-3, aluminum and alloys"],
        drill: [200, 300, "Table 4-2, aluminum and alloys"], drillFeed: true,
        rough: [400, 1000, "Table 8-1, end milling, aluminum"], finish: [400, 1000, "Table 8-1, end milling, aluminum"],
        chip: [0.003, 0.011, "Table 8-3, end mills, aluminum column"] },
      insert: [2820, 2820, "wrought aluminum, 5000, 6000 and 7000 series"],
      hv: { mill: 1000, drill: 600, row: "A" } },
    { id: "alCast", name: "Aluminium casting, 8 to 12% silicon",
      hss: { turn: [200, 300, "Table 7-2, aluminum and its alloys"], turnFeed: [0.003, 0.020, "Table 7-3, aluminum and alloys"],
        drill: [200, 300, "Table 4-2, aluminum and alloys"], drillFeed: true,
        rough: [400, 1000, "Table 8-1, end milling, aluminum"], finish: [400, 1000, "Table 8-1, end milling, aluminum"],
        chip: [0.003, 0.011, "Table 8-3, end mills, aluminum column"] },
      hv: { mill: 650, drill: 390, row: "B" } },
    { id: "brass", name: "Brass, free-cutting (C360)",
      hss: { turn: [100, 200, "Table 7-2, ordinary brass and bronze"], turnFeed: [0.003, 0.020, "Table 7-3, brass and bronze"],
        drill: [200, 300, "Table 4-2, brass"], drillFeed: true,
        rough: [100, 200, "Table 8-1, end milling, brass, yellow"], finish: [100, 200, "Table 8-1, end milling, brass, yellow"],
        chip: [0.003, 0.007, "Table 8-3, end mills, bronze column (it has no brass column)"] },
      insert: [1170, 1170, "brass"],
      hv: { mill: 500, drill: 375, row: "C" } },
    { id: "bronze", name: "Phosphor bronze",
      hss: { turn: [40, 60, "Table 7-2, high-tensile bronze"], turnFeed: [0.003, 0.020, "Table 7-3, high-tensile bronze"],
        drill: [70, 150, "Table 4-2, bronze, high tensile"], drillFeed: true,
        rough: [30, 80, "Table 8-1, end milling, bronze, phosphor and manganese"], finish: [30, 80, "Table 8-1, end milling, bronze, phosphor and manganese"],
        chip: [0.003, 0.007, "Table 8-3, end mills, bronze column"] },
      hv: { mill: 225, drill: 170, row: "C" } },
    { id: "copper", name: "Copper",
      hss: { turn: [60, 80, "Table 7-2, copper"], turnFeed: [0.003, 0.020, "Table 7-3, copper"],
        drill: [60, 70, "Table 9-1, drilling, copper. Table 4-2 of the same manual says 200 to 300; the lower is used"],
        rough: [60, 80, "Table 9-1, end milling, copper"], finish: [60, 80, "Table 9-1, end milling, copper"] },
      hv: { mill: 225, drill: 170, row: "C" } },
    { id: "ti", name: "Titanium alloy", hardness: true,
      hss: {}, hv: { mill: 150, drill: 100, row: "F", hard: { mill: 75, drill: 75, row: "H" } } },
    { id: "nickel", name: "High-temperature nickel alloy (Inconel, Hastelloy, Monel)", hardness: true,
      hss: {}, hv: { mill: 70, drill: 70, row: "F", hard: { mill: 50, drill: 50, row: "H" } } }
  ];

  /* HSS twist drill feed by diameter, Table 4-4: [drill diameter in, feed in/rev].
     At 1/8 in the table prints 0.002 to 0.003; the lower is used. */
  var HSS_DRILL_FEED = [
    [0.0625, 0.0015], [0.125, 0.002], [0.1875, 0.004], [0.25, 0.005], [0.3125, 0.005], [0.375, 0.006],
    [0.4375, 0.007], [0.5, 0.008], [0.5625, 0.008], [0.625, 0.009], [0.6875, 0.009], [0.75, 0.010],
    [0.8125, 0.010], [0.875, 0.011], [0.9375, 0.012], [1, 0.013], [1.0625, 0.013], [1.125, 0.014],
    [1.1875, 0.014], [1.25, 0.015], [1.5, 0.015], [1.5625, 0.016], [2, 0.016]
  ];

  /* Solid carbide chip loads in units of 0.00001 in, taken by script from the maker's sheets.
     Rows: A aluminium, B aluminium with silicon, C copper alloys, D free-machining and low-carbon steel,
     E other steel and 300 stainless, F precipitation stainless, D/H tool steel, titanium, nickel (to 37 HRC),
     G and H the 38 to 45 HRC rows for E and F. */
  var CARBIDE = {
    millDia: [0.015, 0.031, 0.047, 0.062, 0.078, 0.093, 0.125, 0.187, 0.25, 0.375, 0.5],
    drillDia: [0.015, 0.031, 0.047, 0.062, 0.078, 0.093, 0.125, 0.187, 0.25],
    /* width and depth of cut the chip loads assume, in cutter diameters: [radial, axial] */
    cutSmall: { slot: [1, 0.2], rough: [0.3, 1], finish: [0.13, 1] },
    cut: { slot: [1, 0.5], rough: [0.6, 1], finish: [0.25, 1] },
    drill: {
      A: [45, 93, 141, 186, 234, 279, 375, 561, 750],
      B: [41, 84, 127, 167, 211, 251, 338, 505, 675],
      C: [36, 74, 113, 149, 187, 223, 300, 449, 600],
      D: [39, 81, 123, 163, 205, 244, 328, 491, 656],
      E: [36, 74, 113, 149, 187, 223, 300, 449, 600],
      F: [23, 47, 71, 93, 117, 140, 188, 281, 375],
      G: [25, 52, 79, 104, 131, 156, 210, 314, 420],
      H: [16, 33, 49, 65, 82, 98, 131, 196, 263]
    },
    mill: {
      2: {
        A: {
          slot: [21, 43, 65, 75, 94, 113, 151, 226, 303, 454, 605],
          rough: [27, 56, 85, 98, 123, 147, 198, 296, 395, 593, 791],
          finish: [30, 62, 94, 108, 136, 162, 217, 325, 435, 652, 869],
        },
        B: {
          slot: [19, 39, 59, 68, 85, 101, 136, 204, 272, 408, 545],
          rough: [25, 51, 77, 88, 111, 132, 178, 266, 356, 534, 712],
          finish: [27, 56, 85, 97, 122, 145, 196, 293, 391, 587, 782],
        },
        C: {
          slot: [17, 35, 52, 60, 76, 90, 121, 181, 242, 363, 484],
          rough: [22, 45, 68, 78, 99, 118, 158, 237, 316, 474, 633],
          finish: [24, 50, 75, 86, 108, 129, 174, 260, 348, 521, 695],
        },
        D: {
          slot: [7, 15, 22, 26, 32, 39, 52, 78, 104, 156, 208],
          rough: [8, 17, 26, 30, 38, 45, 61, 91, 122, 183, 245],
          finish: [9, 19, 29, 34, 42, 51, 68, 102, 136, 204, 272],
        },
        E: {
          slot: [7, 14, 21, 24, 30, 35, 48, 71, 95, 143, 190],
          rough: [8, 16, 24, 28, 35, 42, 56, 84, 112, 168, 224],
          finish: [9, 18, 27, 31, 39, 46, 62, 93, 124, 186, 248],
        },
        F: {
          slot: [4, 8, 13, 15, 19, 22, 30, 44, 59, 89, 119],
          rough: [5, 10, 15, 17, 22, 26, 35, 52, 70, 105, 140],
          finish: [5, 11, 17, 19, 24, 29, 39, 58, 78, 116, 155],
        },
        G: {
          slot: [3, 7, 10, 12, 15, 18, 24, 36, 48, 71, 95],
          rough: [4, 8, 12, 14, 17, 21, 28, 42, 56, 84, 112],
          finish: [4, 9, 14, 16, 20, 23, 31, 47, 63, 94, 125],
        },
        H: {
          slot: [2, 4, 6, 7, 9, 11, 15, 22, 30, 45, 59],
          rough: [2, 5, 8, 9, 11, 13, 17, 26, 35, 52, 70],
          finish: [3, 6, 8, 10, 12, 15, 20, 29, 39, 59, 78],
        },
      },
      3: {
        A: {
          slot: [19, 39, 59, 68, 85, 101, 136, 204, 272, 408, 545],
          rough: [25, 51, 77, 88, 111, 132, 178, 266, 356, 534, 712],
          finish: [27, 56, 85, 97, 122, 145, 196, 293, 391, 587, 782],
        },
        B: {
          slot: [17, 35, 53, 61, 76, 91, 123, 183, 245, 368, 490],
          rough: [22, 46, 69, 79, 100, 119, 160, 240, 320, 480, 640],
          finish: [24, 50, 76, 87, 110, 131, 176, 263, 352, 528, 704],
        },
        C: {
          slot: [15, 31, 47, 54, 68, 81, 109, 163, 218, 327, 436],
          rough: [20, 41, 62, 71, 89, 106, 142, 213, 285, 427, 569],
          finish: [22, 45, 68, 78, 98, 116, 156, 234, 313, 469, 626],
        },
        D: {
          slot: [6, 13, 20, 23, 29, 35, 47, 70, 94, 140, 187],
          rough: [8, 16, 24, 27, 34, 41, 55, 82, 110, 165, 220],
          finish: [8, 17, 26, 30, 38, 45, 61, 91, 122, 183, 245],
        },
        E: {
          slot: [6, 12, 18, 21, 27, 32, 43, 64, 86, 128, 171],
          rough: [7, 14, 22, 25, 31, 37, 50, 75, 101, 151, 201],
          finish: [8, 16, 24, 28, 35, 42, 56, 84, 112, 168, 224],
        },
        F: {
          slot: [4, 8, 12, 13, 17, 20, 27, 40, 53, 80, 107],
          rough: [4, 9, 14, 16, 20, 23, 31, 47, 63, 94, 126],
          finish: [5, 10, 15, 17, 22, 26, 35, 52, 70, 105, 140],
        },
        G: {
          slot: [3, 6, 9, 11, 13, 16, 21, 32, 43, 64, 86],
          rough: [3, 7, 11, 12, 16, 19, 25, 38, 50, 75, 101],
          finish: [4, 8, 12, 14, 18, 21, 28, 42, 56, 85, 113],
        },
        H: {
          slot: [2, 4, 6, 7, 8, 10, 13, 20, 27, 40, 53],
          rough: [2, 4, 7, 8, 10, 12, 16, 24, 31, 47, 63],
          finish: [2, 5, 8, 9, 11, 13, 18, 26, 35, 53, 70],
        },
      },
      4: {
        A: {
          slot: [17, 35, 52, 60, 76, 90, 121, 181, 242, 363, 484],
          rough: [22, 45, 68, 78, 99, 118, 158, 237, 316, 474, 633],
          finish: [24, 50, 75, 86, 108, 129, 174, 260, 348, 521, 695],
        },
        B: {
          slot: [15, 31, 47, 54, 68, 81, 109, 163, 218, 327, 436],
          rough: [20, 41, 62, 71, 89, 106, 142, 213, 285, 427, 569],
          finish: [22, 45, 68, 78, 98, 116, 156, 234, 313, 469, 626],
        },
        C: {
          slot: [13, 28, 42, 48, 60, 72, 97, 145, 194, 290, 387],
          rough: [17, 36, 55, 63, 79, 94, 127, 189, 253, 380, 506],
          finish: [19, 40, 60, 69, 87, 103, 139, 208, 278, 417, 556],
        },
        D: {
          slot: [6, 12, 18, 21, 26, 31, 42, 62, 83, 125, 166],
          rough: [7, 14, 21, 24, 31, 36, 49, 73, 98, 147, 196],
          finish: [7, 15, 23, 27, 34, 40, 54, 81, 109, 163, 217],
        },
        E: {
          slot: [5, 11, 16, 19, 24, 28, 38, 57, 76, 114, 152],
          rough: [6, 13, 19, 22, 28, 33, 45, 67, 89, 134, 179],
          finish: [7, 14, 21, 25, 31, 37, 50, 74, 99, 149, 199],
        },
        F: {
          slot: [3, 7, 10, 12, 15, 18, 24, 36, 48, 71, 95],
          rough: [4, 8, 12, 14, 17, 21, 28, 42, 56, 84, 112],
          finish: [4, 9, 13, 15, 19, 23, 31, 46, 62, 93, 124],
        },
        G: {
          slot: [3, 5, 8, 9, 12, 14, 19, 28, 38, 57, 76],
          rough: [3, 6, 10, 11, 14, 17, 22, 33, 45, 67, 89],
          finish: [3, 7, 11, 12, 16, 19, 25, 37, 50, 75, 100],
        },
        H: {
          slot: [2, 3, 5, 6, 7, 9, 12, 18, 24, 36, 48],
          rough: [2, 4, 6, 7, 9, 10, 14, 21, 28, 42, 56],
          finish: [2, 4, 7, 8, 10, 12, 16, 23, 31, 47, 63],
        },
      },
    }
  };

  /* Class 6H minor diameter tolerance by pitch, mm (the maximum minus the minimum in the AmesWeb chart). */
  var TD1_6H = {
    0.35: 0.100, 0.4: 0.112, 0.45: 0.125, 0.5: 0.140, 0.6: 0.160, 0.7: 0.180, 0.75: 0.190, 0.8: 0.200,
    1: 0.236, 1.25: 0.265, 1.5: 0.300, 1.75: 0.335, 2: 0.375, 2.5: 0.450, 3: 0.500, 3.5: 0.560,
    4: 0.600, 4.5: 0.670, 5: 0.710, 5.5: 0.750, 6: 0.800
  };

  /* [diameter mm, pitch mm, wall-chart drill mm where the Newman chart lists one] */
  var METRIC_COARSE = [
    [1.6, 0.35, 1.25], [2, 0.4, 1.6], [2.5, 0.45, 2.05], [3, 0.5, 2.5], [3.5, 0.6, 2.9], [4, 0.7, 3.3],
    [5, 0.8, 4.2], [6, 1, 5], [7, 1, 6], [8, 1.25, 6.8], [10, 1.5, 8.5], [12, 1.75, 10.2], [14, 2, 12],
    [16, 2, 14], [18, 2.5, 15.5], [20, 2.5, 17.5], [22, 2.5, 19.5], [24, 3, 21], [27, 3, 24],
    [30, 3.5, 26.5], [33, 3.5, 29.5], [36, 4, 32], [39, 4, 35], [42, 4.5], [48, 5], [56, 5.5], [64, 6]
  ];
  var METRIC_FINE = [
    [8, 1], [10, 1.25], [10, 1], [10, 0.75], [12, 1.5], [12, 1.25], [12, 1], [14, 1.5], [15, 1], [16, 1.5],
    [17, 1], [18, 1.5], [20, 1.5], [20, 1], [22, 1.5], [24, 2], [25, 1.5], [27, 2], [30, 2], [30, 1.5],
    [33, 2], [35, 1.5], [36, 2], [39, 2], [40, 1.5], [42, 2]
  ];

  /* [name, major diameter in, threads per inch, class 2B minor diameter min, max (Table 7-10),
     wall-chart drill (Table 4-5) as a decimal] */
  var UNC = [
    ["#1-64", 0.073, 64, 0.0561, 0.0623, 0.0595], ["#2-56", 0.086, 56, 0.0667, 0.0737, 0.07],
    ["#3-48", 0.099, 48, 0.0764, 0.0845, 0.0785], ["#4-40", 0.112, 40, 0.0849, 0.0939, 0.089],
    ["#5-40", 0.125, 40, 0.0979, 0.1062, 0.1015], ["#6-32", 0.138, 32, 0.104, 0.114, 0.1065],
    ["#8-32", 0.164, 32, 0.130, 0.139, 0.136], ["#10-24", 0.19, 24, 0.145, 0.156, 0.1495],
    ["#12-24", 0.216, 24, 0.171, 0.181, 0.177], ["1/4-20", 0.25, 20, 0.196, 0.207, 0.201],
    ["5/16-18", 0.3125, 18, 0.252, 0.265, 0.257], ["3/8-16", 0.375, 16, 0.307, 0.321, 0.3125],
    ["7/16-14", 0.4375, 14, 0.360, 0.376, 0.368], ["1/2-13", 0.5, 13, 0.417, 0.434, 0.421875],
    ["9/16-12", 0.5625, 12, 0.472, 0.490, 0.484375], ["5/8-11", 0.625, 11, 0.527, 0.546, 0.53125],
    ["3/4-10", 0.75, 10, 0.642, 0.663, 0.65625], ["7/8-9", 0.875, 9, 0.755, 0.778, 0.765625],
    ["1-8", 1, 8, 0.865, 0.890, 0.875]
  ];
  /* Table 4-5 lists 12-18, 7/8-16 and 1-14 as fine threads. Table 7-10 gives 12-28, 7/8-14 and 1-12, used here. */
  var UNF = [
    ["#0-80", 0.06, 80, 0.0465, 0.0514, 0.046875], ["#1-72", 0.073, 72, 0.0580, 0.0635, 0.0595],
    ["#2-64", 0.086, 64, 0.0691, 0.0753, 0.07], ["#3-56", 0.099, 56, 0.0797, 0.0865, 0.082],
    ["#4-48", 0.112, 48, 0.0894, 0.0968, 0.0935], ["#5-44", 0.125, 44, 0.1004, 0.1079, 0.104],
    ["#6-40", 0.138, 40, 0.111, 0.119, 0.113], ["#8-36", 0.164, 36, 0.134, 0.142, 0.136],
    ["#10-32", 0.19, 32, 0.156, 0.164, 0.159], ["#12-28", 0.216, 28, 0.177, 0.186, 0.182],
    ["1/4-28", 0.25, 28, 0.211, 0.220, 0.213], ["5/16-24", 0.3125, 24, 0.267, 0.277, 0.272],
    ["3/8-24", 0.375, 24, 0.330, 0.340, 0.332], ["7/16-20", 0.4375, 20, 0.383, 0.395, 0.390625],
    ["1/2-20", 0.5, 20, 0.446, 0.457, 0.453125], ["9/16-18", 0.5625, 18, 0.502, 0.515, 0.515625],
    ["5/8-18", 0.625, 18, 0.565, 0.578, 0.578125], ["3/4-16", 0.75, 16, 0.682, 0.696, 0.6875],
    ["7/8-14", 0.875, 14, 0.798, 0.814, null], ["1-12", 1, 12, 0.910, 0.928, null]
  ];

  /* Number and letter drills, inches (Wikipedia, Drill bit sizes; checked against Table 4-1). */
  var GAUGE_DRILLS = [
    ["#80", 0.0135], ["#79", 0.0145], ["#78", 0.0160], ["#77", 0.0180], ["#76", 0.0200],
    ["#75", 0.0210], ["#74", 0.0225], ["#73", 0.0240], ["#72", 0.0250], ["#71", 0.0260],
    ["#70", 0.0280], ["#69", 0.0292], ["#68", 0.0310], ["#67", 0.0320], ["#66", 0.0330],
    ["#65", 0.0350], ["#64", 0.0360], ["#63", 0.0370], ["#62", 0.0380], ["#61", 0.0390],
    ["#60", 0.0400], ["#59", 0.0410], ["#58", 0.0420], ["#57", 0.0430], ["#56", 0.0465],
    ["#55", 0.0520], ["#54", 0.0550], ["#53", 0.0595], ["#52", 0.0635], ["#51", 0.0670],
    ["#50", 0.0700], ["#49", 0.0730], ["#48", 0.0760], ["#47", 0.0785], ["#46", 0.0810],
    ["#45", 0.0820], ["#44", 0.0860], ["#43", 0.0890], ["#42", 0.0935], ["#41", 0.0960],
    ["#40", 0.0980], ["#39", 0.0995], ["#38", 0.1015], ["#37", 0.1040], ["#36", 0.1065],
    ["#35", 0.1100], ["#34", 0.1110], ["#33", 0.1130], ["#32", 0.1160], ["#31", 0.1200],
    ["#30", 0.1285], ["#29", 0.1360], ["#28", 0.1405], ["#27", 0.1440], ["#26", 0.1470],
    ["#25", 0.1495], ["#24", 0.1520], ["#23", 0.1540], ["#22", 0.1570], ["#21", 0.1590],
    ["#20", 0.1610], ["#19", 0.1660], ["#18", 0.1695], ["#17", 0.1730], ["#16", 0.1770],
    ["#15", 0.1800], ["#14", 0.1820], ["#13", 0.1850], ["#12", 0.1890], ["#11", 0.1910],
    ["#10", 0.1935], ["#9", 0.1960], ["#8", 0.1990], ["#7", 0.2010], ["#6", 0.2040], ["#5", 0.2055],
    ["#4", 0.2090], ["#3", 0.2130], ["#2", 0.2210], ["#1", 0.2280], ["A", 0.2340], ["B", 0.2380],
    ["C", 0.2420], ["D", 0.2460], ["E", 0.2500], ["F", 0.2570], ["G", 0.2610], ["H", 0.2660],
    ["I", 0.2720], ["J", 0.2770], ["K", 0.2810], ["L", 0.2900], ["M", 0.2950], ["N", 0.3020],
    ["O", 0.3160], ["P", 0.3230], ["Q", 0.3320], ["R", 0.3390], ["S", 0.3480], ["T", 0.3580],
    ["U", 0.3680], ["V", 0.3770], ["W", 0.3860], ["X", 0.3970], ["Y", 0.4040], ["Z", 0.4130],
  ];

  var api = {
    SOURCES: SOURCES, MATERIALS: MATERIALS, HSS_DRILL_FEED: HSS_DRILL_FEED, CARBIDE: CARBIDE, TD1_6H: TD1_6H,
    METRIC_COARSE: METRIC_COARSE, METRIC_FINE: METRIC_FINE, UNC: UNC, UNF: UNF, GAUGE_DRILLS: GAUGE_DRILLS
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CutData = api;
})(typeof window !== "undefined" ? window : this);
