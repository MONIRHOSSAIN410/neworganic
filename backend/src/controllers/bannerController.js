import Banner from "../models/Banner.js";
import {
  getCachedBanners,
  getRequestBaseUrl,
  invalidateBannersCache,
  isMediaProxyUrl,
  serializeBanner,
} from "../utils/storeCache.js";

export async function listBanners(req, res) {
  try {
    const baseUrl = getRequestBaseUrl(req);
    const banners = (await getCachedBanners()).filter((b) => b.isActive);
    res.set("Cache-Control", "public, max-age=0, must-revalidate");
    res.json(banners.map((b) => serializeBanner(b, baseUrl)));
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch banners" });
  }
}

export async function listAllBanners(req, res) {
  try {
    const baseUrl = getRequestBaseUrl(req);
    const banners = await getCachedBanners();
    res.json(banners.map((b) => serializeBanner(b, baseUrl)));
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch banners" });
  }
}

export async function createBanner(req, res) {
  try {
    const banner = await Banner.create(req.body);
    invalidateBannersCache(String(banner._id));
    res.status(201).json(banner);
  } catch (error) {
    res.status(400).json({ message: error.message || "Failed to create banner" });
  }
}

export async function updateBanner(req, res) {
  try {
    const data = { ...req.body };
    if (isMediaProxyUrl(data.image)) delete data.image;
    const banner = await Banner.findByIdAndUpdate(req.params.id, data, {
      new: true,
      runValidators: true,
    });
    if (!banner) return res.status(404).json({ message: "Banner not found" });
    invalidateBannersCache(String(banner._id));
    res.json(banner);
  } catch (error) {
    res.status(400).json({ message: error.message || "Failed to update banner" });
  }
}

export async function deleteBanner(req, res) {
  try {
    const banner = await Banner.findByIdAndDelete(req.params.id);
    if (!banner) return res.status(404).json({ message: "Banner not found" });
    invalidateBannersCache(String(banner._id));
    res.json({ message: "Banner deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Failed to delete banner" });
  }
}
