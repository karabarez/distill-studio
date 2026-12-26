export interface MapPoint {
  name: string;
  /** Normalized SVG coordinates on 1000x500 equirectangular world map */
  x: number;
  y: number;
}

const CITY_COORDS: Record<string, [number, number]> = {
  'new york': [294, 140],
  nyc: [294, 140],
  'san francisco': [162, 148],
  washington: [286, 145],
  toronto: [280, 128],
  london: [499, 108],
  paris: [506, 117],
  frankfurt: [524, 111],
  berlin: [537, 105],
  germany: [528, 110],
  madrid: [490, 140],
  rome: [534, 136],
  cairo: [586, 175],
  suez: [591, 173],
  dubai: [654, 189],
  mumbai: [702, 206],
  delhi: [715, 180],
  singapore: [788, 252],
  beijing: [824, 142],
  shanghai: [838, 168],
  taiwan: [838, 190],
  taipei: [838, 190],
  seoul: [852, 150],
  tokyo: [888, 155],
  sydney: [920, 345],
  'sao paulo': [370, 320],
  mexico: [222, 200],
  moscow: [604, 96],
  istanbul: [580, 138],
  panama: [279, 232],
};

/** Map position of a known city, or undefined if it is not in the built-in list. */
export function findCityPoint(name: string): { x: number; y: number } | undefined {
  const match = CITY_COORDS[name.trim().toLowerCase()];
  return match && { x: match[0], y: match[1] };
}

export function parseArticleEvidence(rawQuote: string, sourceOrUrl: string) {
  let source = sourceOrUrl.trim() || 'RESEARCH REPORT';
  try {
    if (source.startsWith('http')) {
      const host = new URL(source).hostname.replace(/^www\./, '');
      source = host.toUpperCase();
    }
  } catch {
    // Keep user-typed source label
  }

  const cleaned = rawQuote.trim() || 'Paste any key quote or headline here.';
  const words = cleaned.split(/\s+/);
  // Pick a punchy 3-5 word phrase near the middle to highlight by default
  const start = Math.max(0, Math.floor(words.length * 0.35));
  const highlight = words.slice(start, Math.min(words.length, start + 5)).join(' ');

  return {
    source,
    date: new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' }).toUpperCase(),
    headline: cleaned.length > 90 ? `${cleaned.slice(0, 87)}...` : cleaned,
    body: cleaned,
    highlight,
  };
}

export function parseCsvEvidence(rawCsv: string, title = 'KEY TREND') {
  const rows = rawCsv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const points: { label: string; value: number }[] = [];
  for (const row of rows) {
    const parts = row.split(/[,:\t]+/).map((p) => p.trim());
    if (parts.length < 2) continue;
    const val = parseFloat(parts[1].replace(/[^0-9.-]/g, ''));
    if (!Number.isNaN(val)) {
      points.push({ label: parts[0], value: val });
    }
  }

  return {
    title,
    unit: rawCsv.includes('$') ? '$' : rawCsv.includes('%') ? '%' : '',
    chartStyle: points.length > 5 ? 'line' : 'bar',
    points:
      points.length >= 2
        ? points
        : [
            { label: '2021', value: 18 },
            { label: '2022', value: 42 },
            { label: '2023', value: 78 },
            { label: '2024', value: 145 },
          ],
  };
}

export function parseRouteEvidence(rawCities: string, title = 'GLOBAL ROUTE') {
  const names = rawCities
    .split(/->|→|,|\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  const points: MapPoint[] = names.map((name, idx) => {
    const key = name.toLowerCase();
    const match = CITY_COORDS[key];
    if (match) return { name: name.toUpperCase(), x: match[0], y: match[1] };
    // Deterministic fallback spread across map if custom city name
    return {
      name: name.toUpperCase(),
      x: 200 + ((idx * 230) % 660),
      y: 130 + ((idx * 75) % 180),
    };
  });

  return {
    title,
    points:
      points.length >= 2
        ? points
        : [
            { name: 'NEW YORK', x: 294, y: 140 },
            { name: 'FRANKFURT', x: 524, y: 111 },
            { name: 'TOKYO', x: 888, y: 155 },
          ],
    callout: `${points.length || 3} KEY NODES CONNECTED`,
  };
}
