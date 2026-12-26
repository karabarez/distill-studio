import { describe, expect, it } from 'vitest';
import { parseArticleEvidence, parseCsvEvidence, parseRouteEvidence } from '../evidence';

describe('evidence-to-visual parsers', () => {
  it('extracts clean domain masthead and auto-highlight phrase from URL + quote', () => {
    const result = parseArticleEvidence(
      'Quantum computers with under one million noisy qubits could factor RSA-2048 within a week.',
      'https://www.reuters.com/technology/quantum-rsa-2026'
    );

    expect(result.source).toBe('REUTERS.COM');
    expect(result.body).toContain('RSA-2048');
    expect(result.highlight.length).toBeGreaterThan(4);
    expect(result.body).toContain(result.highlight);
  });

  it('parses CSV rows, detects currency/percentage units, and picks bar vs line chart', () => {
    const bar = parseCsvEvidence('2022, $12\n2023, $38\n2024, $95', 'REVENUE');
    expect(bar.title).toBe('REVENUE');
    expect(bar.unit).toBe('$');
    expect(bar.chartStyle).toBe('bar');
    expect(bar.points).toEqual([
      { label: '2022', value: 12 },
      { label: '2023', value: 38 },
      { label: '2024', value: 95 },
    ]);

    const line = parseCsvEvidence('Q1: 5%\nQ2: 12%\nQ3: 18%\nQ4: 29%\nQ5: 44%\nQ6: 61%');
    expect(line.unit).toBe('%');
    expect(line.chartStyle).toBe('line');
    expect(line.points.length).toBe(6);

    // Falls back safely when given invalid text
    const fallback = parseCsvEvidence('not valid csv');
    expect(fallback.points.length).toBeGreaterThanOrEqual(2);
  });

  it('maps known global cities and deterministically places custom locations', () => {
    const route = parseRouteEvidence('New York -> London -> Tokyo', 'CABLE ROUTE');
    expect(route.title).toBe('CABLE ROUTE');
    expect(route.points.map((p) => p.name)).toEqual(['NEW YORK', 'LONDON', 'TOKYO']);
    expect(route.points[0].x).toBeLessThan(route.points[1].x);
    expect(route.points[1].x).toBeLessThan(route.points[2].x);

    const custom1 = parseRouteEvidence('Atlantis, Gotham');
    const custom2 = parseRouteEvidence('Atlantis, Gotham');
    expect(custom1.points).toEqual(custom2.points);
  });
});
