import crypto from "crypto";
import Product from "../models/Product.js";
import Category from "../models/Category.js";
import Banner from "../models/Banner.js";
import Setting from "../models/Setting.js";

export const DEFAULT_SETTINGS = {
  key: "site_settings",
  shopName: "Savory Nest",
  shopLogo: "/image/savory.jpg",
  heroImage: "",
  heroTitle: "Nature's best,",
  heroAccent: "delivered fresh.",
  heroSubtitle: "GOOD FOOD, GOOD MOOD",
  heroCopy: "Shop honest ingredients, organic pantry essentials and everyday goodness for your family.",
  heroLink: "#products",
  hotline: "01758749698",
  email: "savorynestbd@proton.me",
  address: "Khilkhet, Dhaka 1229",
  facebookLink: "https://www.facebook.com/savorynestbd",
  deliveryInsideDhaka: 80,
  deliveryOutsideDhaka: 140,
};

const cache = {
  products: null,
  categories: null,
  banners: null,
  settings: null,
};

const pending = {
  products: null,
  categories: null,
  banners: null,
  settings: null,
};

// Map of mediaKey -> { buffer: Buffer, mimeType: string, etag: string }
const mediaMap = new Map();

function parseDataUrl(value) {
  if (typeof value !== "string" || !value.startsWith("data:")) return null;
  const marker = ";base64,";
  const markerIdx = value.indexOf(marker);
  if (markerIdx === -1) return null;
  const mimeType = value.slice(5, markerIdx).split(";")[0] || "application/octet-stream";
  const base64Data = value.slice(markerIdx + marker.length);
  const buffer = Buffer.from(base64Data, "base64");
  const etag = crypto.createHash("sha1").update(buffer).digest("hex").slice(0, 16);
  return { buffer, mimeType, etag };
}

function registerMedia(key, value) {
  if (typeof value !== "string" || !value.startsWith("data:")) {
    return null;
  }
  const existing = mediaMap.get(key);
  if (existing && existing.sourceLength === value.length && existing.sourceHead === value.slice(0, 64)) {
    return existing.etag;
  }
  const parsed = parseDataUrl(value);
  if (!parsed) return null;
  mediaMap.set(key, {
    ...parsed,
    sourceLength: value.length,
    sourceHead: value.slice(0, 64),
  });
  return parsed.etag;
}

export function getRequestBaseUrl(req) {
  const forwardedProto = req.headers["x-forwarded-proto"];
  const proto = (typeof forwardedProto === "string" ? forwardedProto.split(",")[0].trim() : "") || req.protocol || "http";
  const host = req.get("host");
  return host ? `${proto}://${host}` : "";
}

export function isMediaProxyUrl(value) {
  return typeof value === "string" && /\/api\/media\/(product|category|banner|settings)\//.test(value);
}

function toMediaUrl(baseUrl, key, value) {
  const etag = registerMedia(key, value);
  if (!etag) return value;
  return `${baseUrl}/api/media/${key}?v=${etag}`;
}

export function serializeProduct(product, baseUrl) {
  if (!product) return product;
  const id = String(product._id);
  const out = {
    ...product,
    image: toMediaUrl(baseUrl, `product/${id}`, product.image),
  };
  if (Array.isArray(product.gallery) && product.gallery.length > 0) {
    out.gallery = product.gallery.map((img, idx) =>
      toMediaUrl(baseUrl, `product/${id}/gallery/${idx}`, img)
    );
  }
  return out;
}

export function serializeCategory(category, baseUrl) {
  if (!category) return category;
  const id = String(category._id);
  return {
    ...category,
    image: category.image ? toMediaUrl(baseUrl, `category/${id}`, category.image) : category.image,
  };
}

export function serializeBanner(banner, baseUrl) {
  if (!banner) return banner;
  const id = String(banner._id);
  return {
    ...banner,
    image: banner.image ? toMediaUrl(baseUrl, `banner/${id}`, banner.image) : banner.image,
  };
}

export function serializeSettings(settings, baseUrl) {
  if (!settings) return settings;
  return {
    ...settings,
    heroImage: settings.heroImage
      ? toMediaUrl(baseUrl, "settings/heroImage", settings.heroImage)
      : settings.heroImage,
    shopLogo: settings.shopLogo
      ? toMediaUrl(baseUrl, "settings/shopLogo", settings.shopLogo)
      : settings.shopLogo,
  };
}

export async function getCachedProducts() {
  if (cache.products) return cache.products;
  if (!pending.products) {
    pending.products = Product.find({ isActive: true })
      .populate("category", "name slug")
      .sort({ createdAt: -1 })
      .lean()
      .then((docs) => {
        for (const p of docs) {
          const id = String(p._id);
          registerMedia(`product/${id}`, p.image);
          if (Array.isArray(p.gallery)) {
            p.gallery.forEach((img, idx) => registerMedia(`product/${id}/gallery/${idx}`, img));
          }
        }
        cache.products = docs;
        return docs;
      })
      .finally(() => {
        pending.products = null;
      });
  }
  return pending.products;
}

export async function getCachedCategories() {
  if (cache.categories) return cache.categories;
  if (!pending.categories) {
    pending.categories = Category.find()
      .sort({ name: 1 })
      .lean()
      .then((docs) => {
        for (const c of docs) {
          if (c.image) registerMedia(`category/${c._id}`, c.image);
        }
        cache.categories = docs;
        return docs;
      })
      .finally(() => {
        pending.categories = null;
      });
  }
  return pending.categories;
}

export async function getCachedBanners() {
  if (cache.banners) return cache.banners;
  if (!pending.banners) {
    pending.banners = Banner.find()
      .sort({ order: 1, createdAt: -1 })
      .lean()
      .then((docs) => {
        for (const b of docs) {
          if (b.image) registerMedia(`banner/${b._id}`, b.image);
        }
        cache.banners = docs;
        return docs;
      })
      .finally(() => {
        pending.banners = null;
      });
  }
  return pending.banners;
}

export async function getCachedSettings() {
  if (cache.settings) return cache.settings;
  if (!pending.settings) {
    pending.settings = (async () => {
      let settings = await Setting.findOne({ key: "site_settings" });
      if (!settings) {
        settings = await Setting.create(DEFAULT_SETTINGS);
      } else {
        let updated = false;
        if (!settings.email) { settings.email = DEFAULT_SETTINGS.email; updated = true; }
        if (settings.deliveryInsideDhaka === undefined || settings.deliveryInsideDhaka === null) {
          settings.deliveryInsideDhaka = DEFAULT_SETTINGS.deliveryInsideDhaka;
          updated = true;
        }
        if (settings.deliveryOutsideDhaka === undefined || settings.deliveryOutsideDhaka === null) {
          settings.deliveryOutsideDhaka = DEFAULT_SETTINGS.deliveryOutsideDhaka;
          updated = true;
        }
        if (updated) await settings.save();
      }
      const plain = settings.toObject ? settings.toObject() : settings;
      if (plain.heroImage) registerMedia("settings/heroImage", plain.heroImage);
      if (plain.shopLogo) registerMedia("settings/shopLogo", plain.shopLogo);
      cache.settings = plain;
      return plain;
    })().finally(() => {
      pending.settings = null;
    });
  }
  return pending.settings;
}

export async function getMediaEntry(key) {
  if (mediaMap.has(key)) return mediaMap.get(key);

  if (key.startsWith("product/")) {
    await getCachedProducts();
    if (mediaMap.has(key)) return mediaMap.get(key);
    // Fallback for inactive products not in active cache
    const parts = key.split("/");
    const id = parts[1];
    if (id) {
      const p = await Product.findById(id).select("image gallery").lean();
      if (p) {
        registerMedia(`product/${id}`, p.image);
        if (Array.isArray(p.gallery)) {
          p.gallery.forEach((img, idx) => registerMedia(`product/${id}/gallery/${idx}`, img));
        }
      }
    }
  } else if (key.startsWith("category/")) {
    await getCachedCategories();
  } else if (key.startsWith("banner/")) {
    await getCachedBanners();
  } else if (key.startsWith("settings/")) {
    await getCachedSettings();
  }

  return mediaMap.get(key) || null;
}

export function invalidateProductsCache(id) {
  cache.products = null;
  if (id) {
    for (const key of mediaMap.keys()) {
      if (key === `product/${id}` || key.startsWith(`product/${id}/gallery/`)) {
        mediaMap.delete(key);
      }
    }
  }
}

export function invalidateCategoriesCache(id) {
  cache.categories = null;
  cache.products = null;
  if (id) mediaMap.delete(`category/${id}`);
}

export function invalidateBannersCache(id) {
  cache.banners = null;
  if (id) mediaMap.delete(`banner/${id}`);
}

export function invalidateSettingsCache() {
  cache.settings = null;
  mediaMap.delete("settings/heroImage");
  mediaMap.delete("settings/shopLogo");
}

export async function warmStoreCache() {
  await Promise.allSettled([
    getCachedSettings(),
    getCachedBanners(),
    getCachedCategories(),
    getCachedProducts(),
  ]);
}
