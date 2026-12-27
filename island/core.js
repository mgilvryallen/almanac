// The island borrows the almanac's own land: it lifts the almanac's script out of index.html
// (everything up to where the almanac starts drawing), so every bioregion, recipe and place
// the almanac learns shows up here too without copying any of it.

export function extractCore(html) {
    const at = html.indexOf('const VALLEY');
    const start = html.lastIndexOf('<script>', at) + '<script>'.length;
    const end = html.indexOf('\nlet state = null;', at);
    if (at < 0 || start < 8 || end < 0) throw new Error("Couldn't find the almanac's script");
    return html.slice(start, end)
        .replace("const canvas = document.getElementById('scene');", "const canvas = document.createElement('canvas');")
        + TAIL;
}

// What the island needs from the almanac, handed over on one object
const TAIL = `
;window.ALM = {
    VALLEY, SCENES, REGIONS, regionFor, l4Here, l4Scene, landFor, isValley, getPlace, useZone, parts,
    toDays, sunCoords, moonCoords, siderealTime, sunAltitude, moonIllumination, makePaper, PAPER, INK,
    setL4(d) { L4 = d; L4_SEEN.clear(); L4_SCENE_SEEN.clear(); },
    hasL4() { return !!L4; }
};
`;
