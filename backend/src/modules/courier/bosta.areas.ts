import { Injectable, Logger } from '@nestjs/common';
import { BostaClient } from './bosta.client';

/** Our governorate key (the `en` name stored on orders and zones) → Bosta's city code */
export const GOVERNORATE_TO_BOSTA: Readonly<Record<string, string>> = {
  Cairo: 'EG-01',
  Alexandria: 'EG-02',
  Beheira: 'EG-04',
  Dakahlia: 'EG-05',
  Qalyubia: 'EG-06',
  Gharbia: 'EG-07',
  'Kafr El Sheikh': 'EG-08',
  Monufia: 'EG-09',
  Sharqia: 'EG-10',
  Ismailia: 'EG-11',
  Suez: 'EG-12',
  'Port Said': 'EG-13',
  Damietta: 'EG-14',
  Faiyum: 'EG-15',
  'Beni Suef': 'EG-16',
  Asyut: 'EG-17',
  Sohag: 'EG-18',
  Minya: 'EG-19',
  Qena: 'EG-20',
  Aswan: 'EG-21',
  Luxor: 'EG-22',
  'Red Sea': 'EG-23',
  'New Valley': 'EG-24',
  Giza: 'EG-25',
  'South Sinai': 'EG-26',
  'North Sinai': 'EG-27',
  Matrouh: 'EG-28',
};

/** Egypt, the only country Bosta delivers in */
const EGYPT_ID = '60e4482c7cb7d4bc4849c4d5';
const TTL_MS = 12 * 60 * 60 * 1000;

export interface BostaArea {
  id: string;
  en: string;
  ar: string;
  zoneEn: string;
  zoneAr: string;
  deliverable: boolean;
}

export interface BostaCity {
  id: string;
  code: string;
  name: string;
  nameAr: string;
  areas: BostaArea[];
}

interface RawCity {
  cityId: string;
  cityName: string;
  cityOtherName?: string;
  cityCode: string;
  districts: Array<{
    zoneName?: string;
    zoneOtherName?: string;
    districtId: string;
    districtName: string;
    districtOtherName?: string;
    dropOffAvailability?: boolean;
  }>;
}

/** Lower-case, no punctuation, Arabic letter variants unified, no leading "El"/"Al"/"ال" */
export function normalizeArea(value: string): string {
  return (value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[ً-ْـ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .split(' ')
    .filter(Boolean)
    .map((w) => w.replace(/^(el|al)(?=\p{L}{3})/u, '').replace(/^ال(?=\p{L}{2})/u, ''))
    .join(' ')
    .replace(/\b0+(\d)/g, '$1')
    .trim();
}

/** Common names people type that Bosta spells differently */
const ALIASES: ReadonlyArray<[RegExp, string]> = [
  [/\bheliopolis\b/, 'masr gedida'],
  [/\b(6th of october|6 of october|sixth of october|october city)\b/, '6 october'],
  [/\b(fifth|5th) settlement\b/, '5th settlement'],
  [/\b(first|1st) settlement\b/, '1st settlement'],
  [/\b(tagamo3?|tagamoa) (5|el khames|khames)\b/, '5th settlement'],
  [/\bmansoura\b/, 'mansourah'],
  [/\bmohandess?in\b/, 'mohandesiin'],
];

function withAliases(text: string): string {
  return ALIASES.reduce((t, [from, to]) => t.replace(from, to), text);
}

/**
 * Bosta's public list of cities and districts (no key needed), kept in memory for 12 hours.
 * Used for the area suggestions at checkout and to turn an address into Bosta's district id.
 */
@Injectable()
export class BostaAreas {
  private readonly logger = new Logger(BostaAreas.name);
  private cache: { at: number; cities: Map<string, BostaCity> } | null = null;
  private loading: Promise<Map<string, BostaCity>> | null = null;

  constructor(private readonly client: BostaClient) {}

  private async load(): Promise<Map<string, BostaCity>> {
    if (this.cache && Date.now() - this.cache.at < TTL_MS) return this.cache.cities;
    if (!this.loading) {
      this.loading = this.client
        .request<RawCity[]>('GET', `/cities/getAllDistricts?countryId=${EGYPT_ID}`, undefined, false)
        .then((raw) => {
          const cities = new Map<string, BostaCity>();
          for (const c of raw || []) {
            cities.set(c.cityCode, {
              id: c.cityId,
              code: c.cityCode,
              name: c.cityName,
              nameAr: c.cityOtherName || c.cityName,
              areas: (c.districts || []).map((d) => ({
                id: d.districtId,
                en: d.districtName,
                ar: d.districtOtherName || d.districtName,
                zoneEn: d.zoneName || '',
                zoneAr: d.zoneOtherName || '',
                deliverable: d.dropOffAvailability !== false,
              })),
            });
          }
          this.cache = { at: Date.now(), cities };
          return cities;
        })
        .catch((error: Error) => {
          this.logger.warn(`Could not load Bosta's areas: ${error.message}`);
          if (this.cache) return this.cache.cities; // keep serving the last good copy
          throw error;
        })
        .finally(() => {
          this.loading = null;
        });
    }
    return this.loading;
  }

  async city(governorate?: string | null): Promise<BostaCity | null> {
    const code = governorate ? GOVERNORATE_TO_BOSTA[governorate] : undefined;
    if (!code) return null;
    return (await this.load()).get(code) ?? null;
  }

  /** Bosta's cities to search for a governorate: Greater Cairo is one place for Bosta */
  private async pool(governorate?: string | null): Promise<{ home: BostaCity; cities: BostaCity[] } | null> {
    const home = await this.city(governorate);
    if (!home) return null;
    const all = await this.load();
    const cities = [home];
    if (GREATER_CAIRO.has(home.code)) {
      for (const code of GREATER_CAIRO) if (code !== home.code && all.get(code)) cities.push(all.get(code)!);
    }
    return { home, cities };
  }

  /** Areas Bosta delivers to for this governorate (checkout suggestions, staff picker) */
  async areas(governorate: string): Promise<Array<{ id: string; en: string; ar: string; zoneEn: string; zoneAr: string }>> {
    const pool = await this.pool(governorate);
    if (!pool) return [];
    const seen = new Set<string>();
    return pool.cities.flatMap((c) =>
      c.areas
        .filter((a) => a.deliverable && !seen.has(a.id) && !seen.has(`n:${a.en}`) && seen.add(a.id) && seen.add(`n:${a.en}`))
        .map((a) => ({ id: a.id, en: a.en, ar: a.ar, zoneEn: a.zoneEn, zoneAr: a.zoneAr })),
    );
  }

  /**
   * Find Bosta's district for an address. In order: the id picked at checkout; an area whose
   * name is exactly what was typed; a zone (neighbourhood) with that name; the longest area or
   * zone name found inside the address; a close spelling (Mohandessin / Mohandesiin).
   * Greater Cairo is searched as one place: Bosta files Mohandessin and Agouza under Cairo.
   */
  async resolve(
    governorate: string | null | undefined,
    pickedId: string | null | undefined,
    texts: Array<string | null | undefined>,
  ): Promise<{ city: BostaCity; area: BostaArea; how: 'picked' | 'name' | 'zone' | 'address' | 'spelling' } | null> {
    const found = await this.pool(governorate);
    if (!found) return null;
    const home = found.home;
    const entries = found.cities.flatMap((city) =>
      city.areas
        .filter((a) => a.deliverable)
        .map((area) => ({
          city,
          area,
          home: city === home,
          names: [area.en, area.ar].map(normalizeArea).filter(Boolean),
          zones: [area.zoneEn, area.zoneAr].map(normalizeArea).filter(Boolean),
        })),
    );
    if (pickedId) {
      const hit = entries.find((e) => e.area.id === pickedId);
      if (hit) return { city: hit.city, area: hit.area, how: 'picked' };
    }
    // The governorate's own name ("Cairo") says nothing about the area
    const governorates = new Set(Object.keys(GOVERNORATE_TO_BOSTA).map(normalizeArea));
    const wanted = texts
      .map((t) => withAliases(normalizeArea(t || '')))
      .filter((t) => t && !governorates.has(t));
    if (!wanted.length) return null;
    const pick = <T extends { home: boolean }>(list: T[]) => list.find((e) => e.home) ?? list[0];

    // 1. Exactly an area name
    for (const w of wanted) {
      const hit = pick(entries.filter((e) => e.names.includes(w)));
      if (hit) return { city: hit.city, area: hit.area, how: 'name' };
    }
    // 2. Exactly a zone name: its area of the same name, else its first area
    for (const w of wanted) {
      const inZone = entries.filter((e) => e.zones.includes(w));
      const hit = pick(inZone.filter((e) => e.names.some((n) => n === w || n.startsWith(`${w} `)))) ?? pick(inZone);
      if (hit) return { city: hit.city, area: hit.area, how: 'zone' };
    }
    // 3. Areas whose name starts with what was typed ("التجمع الخامس" → "التجمع الخامس - الحي ١")
    for (const w of wanted) {
      if (w.length < 5) continue;
      const hits = entries
        .filter((e) => e.names.some((n) => n.startsWith(`${w} `)))
        .sort((x, y) => Number(y.home) - Number(x.home) || Math.min(...x.names.map((n) => n.length)) - Math.min(...y.names.map((n) => n.length)));
      if (hits[0]) return { city: hits[0].city, area: hits[0].area, how: 'zone' };
    }
    // 4. The longest area or zone name that appears as whole words in the address
    let best: { e: (typeof entries)[number]; len: number; zone: boolean } | null = null;
    for (const e of entries) {
      for (const [list, zone] of [
        [e.names, false],
        [e.zones, true],
      ] as const) {
        for (const n of list) {
          if (n.length < 4) continue;
          const longer = !best || n.length > best.len || (n.length === best.len && !zone && best.zone) || (n.length === best.len && e.home && !best.e.home);
          if (longer && wanted.some((w) => ` ${w} `.includes(` ${n} `))) best = { e, len: n.length, zone };
        }
      }
    }
    if (best) {
      const e = best.zone
        ? pick(entries.filter((x) => x.zones.some((z) => best!.e.zones.includes(z)) && x.names.some((n) => best!.e.zones.includes(n)))) ?? best.e
        : best.e;
      return { city: e.city, area: e.area, how: 'address' };
    }
    // 5. A close spelling of an area or zone name (only for a short typed area, not a whole address)
    for (const w of wanted) {
      if (w.length < 6 || w.split(' ').length > 3) continue;
      const near = entries
        .map((e) => ({ e, d: Math.min(...e.names.map((n) => distance(n, w)), ...e.zones.map((z) => distance(z, w) + 0.5)) }))
        .filter((x) => x.d <= (w.length >= 9 ? 2 : 1))
        .sort((x, y) => x.d - y.d || Number(y.e.home) - Number(x.e.home));
      if (near[0]) return { city: near[0].e.city, area: near[0].e.area, how: 'spelling' };
    }
    return null;
  }
}

/** Cairo, Giza and Qalyubia: Bosta's lists overlap at their borders */
const GREATER_CAIRO = new Set(['EG-01', 'EG-25', 'EG-06']);

/** Edit distance between two short strings */
function distance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 99;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length];
}
