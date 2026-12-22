# Speeds, feeds and tap drill calculator

Choose the work material and the tool to get a starting surface speed, RPM and feed for turning, drilling
and end milling. It also gives the tap drill for metric, UNC and UNF threads, and converts between SFM,
m/min and RPM. It runs in the browser, works offline and sends nothing anywhere.

Part of [Open MSME](https://sreenivas-sadhu-prabhakara.github.io/openmsme/), free tools for small businesses
in India and the Philippines.

## Who it is for

CNC and conventional machinists who set cutting parameters from worn charts or by feel.

## What it does

- **Speeds and feeds.** 16 material groups, with high-speed steel, brazed carbide, carbide insert or solid
  carbide tools. You must choose the tool material and the stock hardness; neither has a default.
- **Your machine's limits.** Enter a top RPM or a list of gear speeds. The feed rate is worked out from the RPM
  the machine can really run.
- **Your own figures.** Type the surface speed or feed from the tool's box and it replaces the table value.
- **Tap drill.** Names a drill that leaves the hole inside the thread limits, shows the drills on either side,
  and checks a drill you already have.
- **RPM and SFM.** Converts either way, in metric or inch.

Where a source has no figure, the tool says so and gives no number.

## The rules and tables it uses

No law applies to this tool. These are the published figures. All were read on 22 December 2026, and all of
them live in `assets/data.js`.

| Used for | Source | Source date |
|---|---|---|
| High-speed steel speeds: Tables 4-2, 7-2, 8-1, 9-1 | [US Army TC 9-524, Fundamentals of Machine Tools](https://archive.org/download/MManuals/UsArmyMachinistFundamentals-machineTools1996.pdf) | October 1996 |
| High-speed steel feeds: Tables 4-4, 7-3, 8-3 | same manual | October 1996 |
| Brazed carbide in turning: 2 to 3 times the high-speed steel speed (note to Table 7-2) | same manual | October 1996 |
| Solid carbide end mills, 2 flutes | [Harvey Tool SF_740800](https://harveyperformance.widen.net/content/5ghzgdabwy/pdf/SF_740800.pdf) | February 2023 |
| Solid carbide end mills, 3 flutes | [Harvey Tool SF_823000](https://harveyperformance.widen.net/content/7gi3w53t9n/pdf/SF_823000.pdf) | July 2019 |
| Solid carbide end mills, 4 flutes | [Harvey Tool SF_740700](https://harveyperformance.widen.net/content/iioelw3y9m/pdf/SF_740700.pdf) | February 2023 |
| Solid carbide drills | [Harvey Tool SF_20000](https://harveyperformance.widen.net/content/ss7jrgaq3k/pdf/SF_20000.pdf) | February 2025 |
| Carbide insert turning, light cut only | [LittleMachineShop.com, Cutting Speeds](https://littlemachineshop.com/pages/cutting-speeds) | undated page |
| Tap drill = outside diameter − pitch | TC 9-524, pages A-8 and A-9 | October 1996 |
| Thread percentage: full depth 0.6495 × pitch a side | TC 9-524, Table 7-9 | October 1996 |
| Metric hole limits, class 6H | [AmesWeb chart to ASME B1.13M](https://amesweb.info/Screws/metric-internal-thread-dimensions-chart.aspx) | undated page |
| UNC and UNF hole limits, class 2B | TC 9-524, Table 7-10 | October 1996 |
| UNC and UNF chart drills | TC 9-524, Table 4-5 | October 1996 |
| Metric coarse chart drills | [Newman Tools](https://www.newmantools.com/tapdrill.htm) | undated page |
| Metric coarse series | [Wikipedia, ISO metric screw thread](https://en.wikipedia.org/wiki/ISO_metric_screw_thread) | undated page |
| Number and letter drill sizes | [Wikipedia, Drill bit sizes](https://en.wikipedia.org/wiki/Drill_bit_sizes) | undated page |
| EN24T hardness, 248 to 302 HB, and its AISI 4340 match | [West Yorkshire Steel, EN24](https://www.westyorkssteel.com/blog/en24-steel-information-strength-in-steel-for-over-100-years/) | undated page |
| EN8, EN9, EN19, EN24 composition | [West Yorkshire Steel](https://www.westyorkssteel.com/carbon-steel/en8/) grade pages | undated pages |

Formulas: RPM = m/min × 1000 ÷ (π × mm), rounded down. Feed rate = feed per tooth × teeth × RPM, or feed per
rev × RPM. 1 ft = 0.3048 m and 1 in = 25.4 mm exactly.

### Choices this tool makes itself

- Where a table gives a range, it starts at the slow end.
- The manual gives one chip load range for every size of high-speed steel end mill. Below 12.7 mm the tool holds
  the chip load to the carbide sheet's value at that diameter. If there is no such value, it gives no feed.
- "Steel, hard" is used for milling medium-carbon and alloy steel, and the "alloy steel" chip load column for
  all plain steels. Both are the slower choice.
- Alloy steel of 29 to 37 HRC gets a high-speed steel drill speed (Table 4-2) but no feed, because Table 4-4 has no
  column for hardened steel.
- The manual gives no width or depth of cut for high-speed steel end mills, so the tool gives none either.
- Your own speed and feed are cleared when you change the operation, material, hardness or tool.
- For steel up to 28 HRC it uses the carbide maker's 29 to 37 HRC column, which is the softest the sheet has.
- The metric drill list is a list of common sizes, not a standard's.
- The table errors and conflicts it found, and what it does about each, are on the "Sources and limits" tab.

## Install and run

There is nothing to install. To use it with no internet connection, download the folder and open `index.html`. Or serve it:

```sh
python3 -m http.server 8137
```

Run the tests (Node 18 or later):

```sh
node --test
```

The logic is in `assets/calc.js` and the page wiring in `assets/app.js`.

## Scope and accuracy

These are starting values. Try them on scrap and adjust. The tool maker's own figure always comes first.

- The high-speed steel figures are from 1996. The solid carbide figures are one maker's, for short uncoated
  cutters: end mills to 12.7 mm, drills to 6.35 mm. Bigger solid carbide tools get no figure.
- Carbide insert speeds cover a light cut only (0.10 mm per rev, 1 mm deep), in seven materials. The source does not
  name the grade or coating. There is no insert figure for alloy steel such as EN19 or EN24.
- It does not cover face mills, reamers, boring bars, threading or tapping speeds.
- It does not adjust for coolant, coating, tool reach, thin radial cuts, or machine power and rigidity.
- It gives no hole size for form (roll) taps, because no published figure was found. It refuses instead of
  showing a cutting-tap drill.
- It does not cover BSP, BSPT, BSW (55 degree) or NPT (taper) threads. UNC and UNF stop at 1 inch.
- Hole limits are for the finished hole. Drills often cut large, so measure a test hole.

Only your machine's speeds and your choice of drills are kept, in this browser on this device. The job is not saved. Print or
save as PDF to keep a copy.

MIT licensed.
