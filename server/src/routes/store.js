const express = require("express");
const { requireAuth, requireVerified } = require("../auth");
const { searchStores, CATEGORIES, GENDERS, SORTS } = require("../storeSearch");
const router = express.Router();
router.use(requireAuth, requireVerified); // only verified accounts can use these routes

// GET /api/store/search?q=black+shirt&category=Tops&gender=men&max_price=50&sort=price_asc
router.get("/search", async (req, res, next) => {
	const { q = "", category = "", gender = "", max_price = "", sort = "relevance" } = req.query;
	// A repeated parameter (?q=a&q=b) arrives as a list, so make sure each one is plain text.
	if ([q, category, gender, max_price, sort].some((v) => typeof v !== "string"))
		return res.status(400).json({ error: "Invalid search." });

	const query = q.trim();
	if (!query && !category)
		return res.status(400).json({ error: "Type something to search for or pick a category." });
	if (query.length > 100)
		return res.status(400).json({ error: "Search must be 100 characters or fewer." });
	if (category && !CATEGORIES.includes(category))
		return res.status(400).json({ error: "Unknown category." });
	if (gender && !GENDERS.includes(gender))
		return res.status(400).json({ error: "Gender must be men or women." });
	if (!SORTS.includes(sort))
		return res.status(400).json({ error: "Unknown sort order." });
	const maxPrice = max_price.trim() === "" ? null : Number(max_price);
	if (maxPrice !== null && (!Number.isFinite(maxPrice) || maxPrice <= 0))
		return res.status(400).json({ error: "Max price must be a number above 0." });

	try {
		res.json(await searchStores({ q: query, category: category || null, gender: gender || null, maxPrice, sort }));
	} catch (e) {
		next(e);
	}
});

module.exports = router;
