import Product from "../models/Product.js";
import { slugify } from "../utils/slugify.js";
import {
  getCachedProducts,
  getRequestBaseUrl,
  invalidateProductsCache,
  isMediaProxyUrl,
  serializeProduct,
} from "../utils/storeCache.js";

export async function listProducts(req, res) {
  const { search, category, featured, limit = 100 } = req.query;
  const maxLimit = Math.min(Number(limit) || 100, 200);
  const baseUrl = getRequestBaseUrl(req);

  res.set("Cache-Control", "public, max-age=0, must-revalidate");

  if (search) {
    const filter = { isActive: true, $text: { $search: search } };
    if (category) filter.category = category;
    if (featured === "true") filter.isFeatured = true;
    const products = await Product.find(filter)
      .populate("category", "name slug")
      .sort({ createdAt: -1 })
      .limit(maxLimit)
      .lean();
    return res.json(products.map((p) => serializeProduct(p, baseUrl)));
  }

  let products = await getCachedProducts();
  if (category) {
    products = products.filter(
      (p) => String(typeof p.category === "object" ? p.category?._id : p.category) === String(category)
    );
  }
  if (featured === "true") {
    products = products.filter((p) => p.isFeatured);
  }
  res.json(products.slice(0, maxLimit).map((p) => serializeProduct(p, baseUrl)));
}

export async function getProduct(req, res) {
  const baseUrl = getRequestBaseUrl(req);
  const cached = (await getCachedProducts()).find((p) => String(p._id) === String(req.params.id));
  if (cached) {
    res.set("Cache-Control", "public, max-age=0, must-revalidate");
    return res.json(serializeProduct(cached, baseUrl));
  }
  const product = await Product.findById(req.params.id).populate("category", "name slug").lean();
  if (!product) return res.status(404).json({ message: "Product not found" });
  res.json(serializeProduct(product, baseUrl));
}

export async function createProduct(req, res) {
  const data = { ...req.body, slug: slugify(req.body.slug || req.body.name) };
  const created = await Product.create(data);
  invalidateProductsCache(String(created._id));
  res.status(201).json(created);
}

export async function updateProduct(req, res) {
  const data = { ...req.body };
  if (data.name || data.slug) data.slug = slugify(data.slug || data.name);
  if (isMediaProxyUrl(data.image)) delete data.image;
  if (Array.isArray(data.gallery) && data.gallery.some(isMediaProxyUrl)) delete data.gallery;
  const product = await Product.findByIdAndUpdate(req.params.id, data, {
    new: true,
    runValidators: true,
  }).populate("category", "name");
  if (!product) return res.status(404).json({ message: "Product not found" });
  invalidateProductsCache(String(product._id));
  res.json(product);
}

export async function deleteProduct(req, res) {
  const product = await Product.findByIdAndDelete(req.params.id);
  if (!product) return res.status(404).json({ message: "Product not found" });
  invalidateProductsCache(String(product._id));
  res.json({ message: "Product deleted" });
}
