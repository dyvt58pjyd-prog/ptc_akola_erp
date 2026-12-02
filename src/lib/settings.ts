import { cache } from "react";
import { prisma } from "./prisma";

/**
 * Application settings, edited in the developer console.
 *
 * Values live in the `Setting` key/value table. Defaults below are the centre's
 * own details, so a fresh installation reads correctly before anything is saved.
 */

export const SETTING_DEFAULTS = {
  "institution.name.en": "Police Training Centre, Akola",
  "institution.name.mr": "पोलीस प्रशिक्षण केंद्र, अकोला",
  "institution.address.en": "Gadanki, Old City · Akola 444002 · Maharashtra Police",
  "institution.address.mr": "गडनकी, जुने शहर · अकोला ४४४००२ · महाराष्ट्र पोलीस",
  "institution.email": "principal@ptcakola.gov.in",
  "institution.phone": "",
  "vendor.name": "Anurag Bawaskar",
  "vendor.email": "",
  "vendor.phone": "",
  "licence.planLabel": "PTC ERP — Annual",
  "licence.defaultDays": "365",
} as const;

export type SettingKey = keyof typeof SETTING_DEFAULTS;
export type Settings = Record<SettingKey, string>;

export const SETTING_KEYS = Object.keys(SETTING_DEFAULTS) as SettingKey[];

/**
 * Settings for this request, with defaults for anything never saved. The row set
 * is tiny and read on almost every page, so it is cached for a minute instead of
 * costing a database round-trip per request; saving settings clears the cache.
 */
let settingsCache: { at: number; values: Settings } | null = null;
const SETTINGS_TTL_MS = 5 * 60_000;

export const getSettings = cache(async (): Promise<Settings> => {
  if (settingsCache && Date.now() - settingsCache.at < SETTINGS_TTL_MS) return settingsCache.values;
  const rows = await prisma.setting.findMany();
  const values = { ...SETTING_DEFAULTS } as Settings;
  for (const row of rows) {
    if (row.key in values) values[row.key as SettingKey] = row.value;
  }
  settingsCache = { at: Date.now(), values };
  return values;
});

/** Stores one value per key; empty strings are kept so a field can be cleared. */
export async function saveSettings(
  values: Partial<Record<SettingKey, string>>,
  updatedByName: string | null
): Promise<void> {
  for (const [key, value] of Object.entries(values)) {
    if (!(key in SETTING_DEFAULTS) || value === undefined) continue;
    await prisma.setting.upsert({
      where: { key },
      update: { value, updatedByName },
      create: { key, value, updatedByName },
    });
  }
  settingsCache = null;
}
