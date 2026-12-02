const express = require("express");
const db = require("../db");
const { requireAuth, requireVerified } = require("../auth");
const router = express.Router();
router.use(requireAuth, requireVerified); // only verified accounts can use these routes

const FEED_PAGE = 20;

// Other people's phones load these pictures, so only https ones are passed on.
const httpsOnly = (url) => (/^https:\/\//i.test(url || "") ? url : null);

// GET /api/sharing/feed?before=123  Everyone's public outfits, newest first.
// `before` is the share_id the previous page ended on. Columns are listed one by one so that private
// details (email, clothing size) are never sent to other users.
router.get("/feed", async (req, res, next) => {
	const { before } = req.query;
	if (
		before !== undefined &&
		(typeof before !== "string" ||
			!/^[1-9]\d*$/.test(before) ||
			!Number.isSafeInteger(Number(before)))
	)
		return res.status(400).json({ error: "Invalid page." });
	try {
		// Asks for one more than a page holds, to know whether there is another page.
		const [rows] = await db.query(
			`SELECT s.share_id, s.outfit_id, s.user_id, s.shared_at, o.outfit_name, o.description, u.first_name, u.last_name
			   FROM Shared_Outfits s
			   JOIN Outfits o ON o.outfit_id = s.outfit_id AND o.user_id = s.user_id
			   JOIN Users u ON u.user_id = s.user_id
			  WHERE s.visibility = 'public' AND u.verified = TRUE ${before ? "AND s.share_id < ?" : ""}
			  ORDER BY s.share_id DESC LIMIT ?`,
			before ? [Number(before), FEED_PAGE + 1] : [FEED_PAGE + 1],
		);
		const page = rows.slice(0, FEED_PAGE);
		if (!page.length) return res.json({ outfits: [], next_before: null });

		const ids = page.map((s) => s.outfit_id);
		const [items] = await db.query(
			`SELECT oi.outfit_id, c.clothing_id, c.name, c.category, c.color, c.brand, c.image_url
			   FROM Outfit_Items oi
			   JOIN Clothing c ON c.clothing_id = oi.clothing_id
			  WHERE oi.outfit_id IN (${ids.map(() => "?").join(",")})
			  ORDER BY oi.outfit_item_id`,
			ids,
		);
		res.json({
			outfits: page.map((s) => ({
				share_id: s.share_id,
				outfit_id: s.outfit_id,
				outfit_name: s.outfit_name,
				description: s.description,
				shared_at: s.shared_at,
				owner_name: `${s.first_name} ${s.last_name[0] ?? ""}`.trim() + (s.last_name ? "." : ""),
				is_mine: s.user_id === req.user.user_id,
				items: items
					.filter((i) => i.outfit_id === s.outfit_id)
					.map(({ outfit_id, ...i }) => ({ ...i, image_url: httpsOnly(i.image_url) })),
			})),
			next_before: rows.length > FEED_PAGE ? page[page.length - 1].share_id : null,
		});
	} catch (e) {
		next(e);
	}
});

router.get("/", async (req, res, next) => {
	try {
		const [rows] = await db.query(
			"SELECT s.share_id, s.outfit_id, s.visibility, s.shared_at, o.outfit_name FROM Shared_Outfits s JOIN Outfits o ON o.outfit_id = s.outfit_id WHERE s.user_id = ? AND o.user_id = ? ORDER BY s.shared_at DESC",
			[req.user.user_id, req.user.user_id],
		);
		res.json(rows);
	} catch (e) {
		next(e);
	}
});
router.post("/:outfitId", async (req, res, next) => {
	const id = Number(req.params.outfitId);
	const visibility = req.body?.visibility ?? "public";
	if (
		!Number.isSafeInteger(id) ||
		id <= 0 ||
		!["public", "private"].includes(visibility)
	)
		return res
			.status(400)
			.json({
				error: "Invalid outfit ID or visibility (public/private).",
			});
	try {
		const [owned] = await db.query(
			"SELECT outfit_id FROM Outfits WHERE outfit_id = ? AND user_id = ?",
			[id, req.user.user_id],
		);
		if (!owned.length)
			return res.status(404).json({ error: "Outfit not found." });
		const [existing] = await db.query(
			"SELECT share_id FROM Shared_Outfits WHERE outfit_id = ? AND user_id = ?",
			[id, req.user.user_id],
		);
		if (existing.length) {
			await db.query(
				"UPDATE Shared_Outfits SET visibility = ? WHERE share_id = ? AND user_id = ?",
				[visibility, existing[0].share_id, req.user.user_id],
			);
			return res.json({
				share_id: existing[0].share_id,
				visibility,
				message: "Sharing updated.",
			});
		}
		const [r] = await db.query(
			"INSERT INTO Shared_Outfits (outfit_id, user_id, visibility) VALUES (?, ?, ?)",
			[id, req.user.user_id, visibility],
		);
		res.status(201).json({
			share_id: r.insertId,
			visibility,
			message: "Sharing saved.",
		});
	} catch (e) {
		next(e);
	}
});
router.delete("/:outfitId", async (req, res, next) => {
	try {
		const [r] = await db.query(
			"DELETE FROM Shared_Outfits WHERE outfit_id = ? AND user_id = ?",
			[req.params.outfitId, req.user.user_id],
		);
		if (!r.affectedRows)
			return res.status(404).json({ error: "Sharing record not found." });
		res.json({ message: "Sharing removed." });
	} catch (e) {
		next(e);
	}
});
module.exports = router;
