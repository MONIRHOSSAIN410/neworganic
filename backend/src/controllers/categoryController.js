import Category from "../models/Category.js";
import Product from "../models/Product.js";
import { slugify } from "../utils/slugify.js";
import {
  getCachedCategories,
  getRequestBaseUrl,
  invalidateCategoriesCache,
  isMediaProxyUrl,
  serializeCategory,
} from "../utils/storeCache.js";

export async function listCategories(req, res) {
  const baseUrl = getRequestBaseUrl(req);
  const all = await getCachedCategories();
  const filtered = req.query.all === "true" ? all : all.filter((c) => c.isActive);
  res.set("Cache-Control", "public, max-age=0, must-revalidate");
  res.json(filtered.map((c) => serializeCategory(c, baseUrl)));
}

export async function createCategory(req, res) {
  const created = await Category.create({ ...req.body, slug: slugify(req.body.slug || req.body.name) });
  invalidateCategoriesCache(String(created._id));
  res.status(201).json(created);
}

export async function updateCategory(req, res) {
  const data = { ...req.body };
  if (data.name || data.slug) data.slug = slugify(data.slug || data.name);
  if (isMediaProxyUrl(data.image)) delete data.image;
  const category = await Category.findByIdAndUpdate(req.params.id, data, { new: true, runValidators: true });
  if (!category) return res.status(404).json({ message: "Category not found" });
  invalidateCategoriesCache(String(category._id));
  res.json(category);
}

export async function deleteCategory(req, res) {
  const used = await Product.exists({ category: req.params.id });
  if (used) return res.status(409).json({ message: "Move or delete products in this category first" });
  const category = await Category.findByIdAndDelete(req.params.id);
  if (!category) return res.status(404).json({ message: "Category not found" });
  invalidateCategoriesCache(String(category._id));
  res.json({ message: "Category deleted" });
}
