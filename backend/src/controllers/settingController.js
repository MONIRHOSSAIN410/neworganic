import Setting from "../models/Setting.js";
import {
  getCachedSettings,
  getRequestBaseUrl,
  invalidateSettingsCache,
  isMediaProxyUrl,
  serializeSettings,
} from "../utils/storeCache.js";

export async function getSettings(req, res) {
  try {
    const baseUrl = getRequestBaseUrl(req);
    const settings = await getCachedSettings();
    res.set("Cache-Control", "public, max-age=0, must-revalidate");
    res.json(serializeSettings(settings, baseUrl));
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch settings" });
  }
}

export async function updateSettings(req, res) {
  try {
    const data = { ...req.body, key: "site_settings" };
    if (isMediaProxyUrl(data.heroImage)) delete data.heroImage;
    if (isMediaProxyUrl(data.shopLogo)) delete data.shopLogo;
    const settings = await Setting.findOneAndUpdate(
      { key: "site_settings" },
      data,
      { new: true, upsert: true, setDefaultsOnInsert: true }
    ).lean();
    invalidateSettingsCache();
    res.json(serializeSettings(settings, getRequestBaseUrl(req)));
  } catch (error) {
    res.status(400).json({ message: error.message || "Failed to update settings" });
  }
}
