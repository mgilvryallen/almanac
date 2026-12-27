// Today's readings for a place, all from free sources with no key:
// Open-Meteo (weather, wind, snow on the ground), iNaturalist (birds seen this week),
// USGS (the nearest river's flow) and NOAA (the tide, on the coast).
// Each part fails on its own: whatever comes back is used, the rest is left out.

const DAY = 86400000;
const iso = d => d.toISOString().slice(0, 10);
const ymd = d => iso(d).replace(/-/g, '');

export async function gather(p, getJson, now = new Date(), onPart = () => {}, opts = {}) {
    const out = { at: now.toISOString() };
    const tasks = {
        weather: () => weather(p, getJson),
        snow: () => snowLine(p, getJson),
        birds: () => birds(p, getJson, now),
        river: () => river(p, getJson),
        tide: () => opts.coast ? tide(p, getJson, now) : null
    };
    await Promise.all(Object.entries(tasks).map(async ([k, f]) => {
        try { out[k] = await f(); } catch (e) { out[k] = null; }
        onPart(k, out[k]);
    }));
    return out;
}

async function weather(p, getJson) {
    const j = await getJson('https://api.open-meteo.com/v1/forecast?latitude=' + p.lat + '&longitude=' + p.lon
        + '&current=temperature_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover,cloud_cover_low,precipitation,rain,snowfall,weather_code,is_day'
        + '&wind_speed_unit=mph&temperature_unit=fahrenheit&timezone=auto');
    const c = j.current;
    return {
        temp: c.temperature_2m, wind: c.wind_speed_10m, gust: c.wind_gusts_10m, dir: c.wind_direction_10m,
        cloud: c.cloud_cover, low: c.cloud_cover_low, precip: c.precipitation, snowfall: c.snowfall,
        code: c.weather_code, elevation: j.elevation
    };
}

// The snow line: snow on the ground at a grid of points around the place, and how high each is.
// The lowest point with snow is the line. The heights also give the range of the land around.
async function snowLine(p, getJson) {
    const lats = [], lons = [];
    const N = 6, span = 0.36;
    for (let i = 0; i < N; i++) for (let k = 0; k < N; k++) {
        lats.push((p.lat + (i / (N - 1) - 0.5) * 2 * span).toFixed(3));
        lons.push((p.lon + (k / (N - 1) - 0.5) * 2 * span / Math.cos(p.lat * Math.PI / 180)).toFixed(3));
    }
    const j = await getJson('https://api.open-meteo.com/v1/forecast?latitude=' + lats.join(',') + '&longitude=' + lons.join(',')
        + '&current=snow_depth&timezone=GMT');
    const pts = [].concat(j).map(r => ({ elev: r.elevation, snow: r.current ? r.current.snow_depth : 0 })).filter(r => isFinite(r.elev));
    if (!pts.length) return null;
    const elevs = pts.map(r => r.elev);
    const snowy = pts.filter(r => r.snow >= 0.03).map(r => r.elev);
    const bare = pts.filter(r => r.snow < 0.03).map(r => r.elev);
    let line = null;
    if (snowy.length) {
        // between the highest bare point below the snow and the lowest snowy one
        const lo = Math.min(...snowy);
        const below = bare.filter(e => e < lo);
        line = below.length ? (lo + Math.max(...below)) / 2 : Math.min(...elevs) - 50;
    }
    return { line, min: Math.min(...elevs), max: Math.max(...elevs), points: pts.length, snowy: snowy.length };
}

async function birds(p, getJson, now) {
    const d1 = iso(new Date(now - 7 * DAY));
    const j = await getJson('https://api.inaturalist.org/v1/observations/species_counts?iconic_taxa=Aves&verifiable=true&radius=30'
        + '&lat=' + p.lat + '&lng=' + p.lon + '&d1=' + d1 + '&per_page=12&locale=en');
    return (j.results || []).map(r => ({
        name: r.taxon.preferred_common_name || r.taxon.name,
        sci: r.taxon.name,
        count: r.count
    })).slice(0, 12);
}

// The biggest river with a gauge near the place (the most water going by)
async function river(p, getJson) {
    const d = 0.3, k = Math.cos(p.lat * Math.PI / 180);
    const box = [p.lon - d / k, p.lat - d, p.lon + d / k, p.lat + d].map(x => x.toFixed(3)).join(',');
    const j = await getJson('https://waterservices.usgs.gov/nwis/iv/?format=json&siteType=ST&siteStatus=active&parameterCd=00060&bBox=' + box);
    const series = (j.value && j.value.timeSeries) || [];
    let best = null;
    for (const s of series) {
        const v = s.values && s.values[0] && s.values[0].value;
        const last = v && v[v.length - 1];
        const cfs = last ? parseFloat(last.value) : NaN;
        if (!isFinite(cfs) || cfs < 0 || Date.now() - Date.parse(last.dateTime) > 3 * DAY) continue; // some gauges listed as active stopped reporting years ago
        if (!best || cfs > best.cfs) best = { cfs, name: tidyName(s.sourceInfo.siteName), at: last.dateTime };
    }
    return best;
}
function tidyName(n) {
    return n.toLowerCase().replace(/\b(nr|near)\b/g, 'near').replace(/\b(ab)\b/g, 'above').replace(/\b(bl)\b/g, 'below')
        .replace(/,?\s+[a-z]{2}$/, '').replace(/\b[a-z]/g, c => c.toUpperCase()).replace(/\b(Near|Above|Below|At)\b/g, w => w.toLowerCase());
}

// The tide now at the nearest NOAA station, and where it sits between today's low and high
async function tide(p, getJson, now) {
    if (p.lon > -50 || p.lat < 15) return null; // NOAA's stations are US waters
    const list = await getJson('https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json?type=tidepredictions');
    let best = null, bestKm = 1e9;
    for (const s of list.stations || []) {
        const km = Math.hypot((s.lat - p.lat) * 111, (s.lng - p.lon) * 111 * Math.cos(p.lat * Math.PI / 180));
        if (km < bestKm) { bestKm = km; best = s; }
    }
    if (!best || bestKm > 60) return null;
    const j = await getJson('https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?product=predictions&datum=MLLW&units=english&time_zone=gmt&format=json&interval=6'
        + '&station=' + best.id + '&begin_date=' + ymd(new Date(now - DAY / 2)) + '&end_date=' + ymd(new Date(+now + DAY / 2)));
    const pr = (j.predictions || []).map(x => ({ t: Date.parse(x.t.replace(' ', 'T') + 'Z'), v: parseFloat(x.v) }));
    if (!pr.length) return null;
    const vs = pr.map(x => x.v), lo = Math.min(...vs), hi = Math.max(...vs);
    let i = pr.findIndex(x => x.t >= +now);
    if (i < 1) i = 1;
    const a = pr[i - 1], b = pr[i];
    const v = a.v + (b.v - a.v) * Math.min(1, Math.max(0, (now - a.t) / Math.max(1, b.t - a.t)));
    return { station: best.name, km: Math.round(bestKm), ft: v, lo, hi, rising: b.v > a.v, curve: pr.filter((_, k) => k % 5 === 0) };
}
