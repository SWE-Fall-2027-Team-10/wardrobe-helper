// Store Search: look for new clothing to buy, filter it, open it at the store, or add it to your wardrobe.
// The searching itself happens on the server (server/src/storeSearch.js).
import { useCallback, useRef, useState } from "react";
import {
	ActivityIndicator,
	FlatList,
	Image,
	Keyboard,
	Linking,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	TextInput,
	View,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { useTheme } from "../../themes/ThemeContext";
import {
	api,
	errorMessage,
	STORE_CATEGORIES,
	StoreCategory,
	StoreGender,
	StoreProduct,
	StoreSort,
} from "../../lib/api";

const SORTS: { value: StoreSort; label: string }[] = [
	{ value: "relevance", label: "Best match" },
	{ value: "price_asc", label: "Price: low to high" },
	{ value: "price_desc", label: "Price: high to low" },
];

const GENDERS: { value: StoreGender | null; label: string }[] = [
	{ value: null, label: "All" },
	{ value: "women", label: "Women" },
	{ value: "men", label: "Men" },
];

const SUGGESTIONS = ["Shirt", "Jacket", "Dress", "Sneakers", "Watch"];

// Opens the same search on a real store's website
const STORES: { name: string; url: (q: string) => string }[] = [
	{ name: "Google Shopping", url: (q) => `https://www.google.com/search?udm=28&q=${q}` },
	{ name: "Amazon", url: (q) => `https://www.amazon.com/s?k=${q}` },
	{ name: "Target", url: (q) => `https://www.target.com/s?searchTerm=${q}` },
	{ name: "Walmart", url: (q) => `https://www.walmart.com/search?q=${q}` },
	{ name: "eBay", url: (q) => `https://www.ebay.com/sch/i.html?_nkw=${q}` },
];

const formatPrice = (price: number | null) =>
	price === null ? "See store for price" : `$${price.toFixed(2)}`;

type Search = {
	q: string;
	category: StoreCategory | null;
	gender: StoreGender | null;
	sort: StoreSort;
};

// What to type into a real store's search box. Like the server, the picked tab replaces
// any "men" or "women" in the search.
const storeQuery = ({ q, category, gender }: Search) =>
	[
		gender ? `${gender}'s` : "",
		gender
			? q
					.replace(/\b(women|woman|men|man|ladies|female|male)(['’]?s)?(?![a-z0-9])/gi, " ")
					.replace(/\s+/g, " ")
					.trim()
			: q,
		category ?? "",
	]
		.filter(Boolean)
		.join(" ");

export default function StoreSearchScreen() {
	const theme = useTheme();
	const [q, setQ] = useState("");
	const [category, setCategory] = useState<StoreCategory | null>(null);
	const [gender, setGender] = useState<StoreGender | null>(null);
	const [sort, setSort] = useState<StoreSort>("relevance");
	const [maxPrice, setMaxPrice] = useState("");
	const [products, setProducts] = useState<StoreProduct[]>([]);
	const [similar, setSimilar] = useState<StoreProduct[]>([]); // same kind of item in other colors
	const [source, setSource] = useState<"live" | "demo">("demo");
	const [searched, setSearched] = useState<Search | null>(null); // the search these results belong to
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState("");
	const [added, setAdded] = useState<string[]>([]); // products added to the wardrobe during this visit
	const [adding, setAdding] = useState<string | null>(null);

	// Counts searches so a slow, older answer can't replace the results of a newer search.
	const latestSearch = useRef(0);

	// Coming back to this tab: forget the "Added" marks, since items may have been deleted in between.
	useFocusEffect(useCallback(() => () => setAdded([]), []));

	// Searches with the current filters. `changes` holds whatever was just tapped, because
	// React updates state after this function has already run.
	const search = async (changes: Partial<Search> = {}) => {
		const next: Search = { q: q.trim(), category, gender, sort, ...changes };
		Keyboard.dismiss();
		const id = ++latestSearch.current;

		if (!next.q && !next.category) {
			setProducts([]);
			setSimilar([]);
			setSearched(null);
			setLoading(false);
			setError("");
			return;
		}

		const limit = maxPrice.trim() === "" ? undefined : Number(maxPrice);
		if (limit !== undefined && !(limit > 0)) {
			setLoading(false);
			setError("Max price must be a number above 0.");
			return;
		}

		setLoading(true);
		setError("");
		try {
			const result = await api.store.search({ ...next, maxPrice: limit });
			if (id !== latestSearch.current) return;
			setProducts(result.products);
			setSimilar(result.similar);
			setSource(result.source);
			setSearched(next);
		} catch (e) {
			if (id === latestSearch.current) setError(errorMessage(e));
		} finally {
			if (id === latestSearch.current) setLoading(false);
		}
	};

	const pickCategory = (value: StoreCategory | null) => {
		setCategory(value);
		void search({ category: value });
	};
	const pickGender = (value: StoreGender | null) => {
		setGender(value);
		void search({ gender: value });
	};
	const pickSort = (value: StoreSort) => {
		setSort(value);
		void search({ sort: value });
	};
	const pickSuggestion = (value: string) => {
		setQ(value);
		void search({ q: value });
	};

	const open = async (url: string) => {
		try {
			await Linking.openURL(url);
		} catch {
			setError("Could not open the store page.");
		}
	};

	const addToWardrobe = async (product: StoreProduct) => {
		setAdding(product.id);
		setError("");
		try {
			await api.clothing.create({
				name: product.title.slice(0, 100),
				category: product.category ?? searched?.category ?? "Other",
				...(product.brand ? { brand: product.brand.slice(0, 100) } : {}),
				// The database holds image links up to 255 characters; longer ones are left out.
				...(product.image_url && product.image_url.length <= 255
					? { image_url: product.image_url }
					: {}),
			});
			setAdded((old) => [...old, product.id]);
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setAdding(null);
		}
	};

	const inputStyle = [
		styles.input,
		{
			color: theme.text,
			backgroundColor: theme.surface,
			borderColor: theme.border,
		},
	];

	const chip = (label: string, selected: boolean, onPress: () => void) => (
		<Pressable
			key={label}
			onPress={onPress}
			accessibilityRole="button"
			accessibilityState={{ selected }}
			style={[
				styles.chip,
				{
					backgroundColor: selected ? theme.primary : theme.surface,
					borderColor: selected ? theme.primary : theme.border,
				},
			]}
		>
			<Text style={{ color: selected ? "#fff" : theme.text }}>{label}</Text>
		</Pressable>
	);

	const header = (
		<View style={styles.header}>
			<Text style={[styles.heading, { color: theme.text }]}>
				Store Search
			</Text>
			<Text style={{ color: theme.textMuted }}>
				Find new pieces for your wardrobe.
			</Text>

			<View
				accessibilityRole="tablist"
				style={[
					styles.tabs,
					{
						backgroundColor: theme.surface,
						borderColor: theme.border,
					},
				]}
			>
				{GENDERS.map((g) => (
					<Pressable
						key={g.label}
						onPress={() => pickGender(g.value)}
						accessibilityRole="tab"
						accessibilityState={{ selected: gender === g.value }}
						style={[
							styles.tab,
							gender === g.value && {
								backgroundColor: theme.primary,
							},
						]}
					>
						<Text
							style={{
								color: gender === g.value ? "#fff" : theme.text,
								fontWeight: "600",
							}}
						>
							{g.label}
						</Text>
					</Pressable>
				))}
			</View>

			<View style={styles.searchRow}>
				<TextInput
					style={[inputStyle, { flex: 1 }]}
					placeholder="Search (e.g. black jacket)"
					placeholderTextColor={theme.textMuted}
					value={q}
					onChangeText={setQ}
					onSubmitEditing={() => search()}
					returnKeyType="search"
					maxLength={100}
					accessibilityLabel="Search stores"
				/>
				<Pressable
					onPress={() => search()}
					accessibilityRole="button"
					style={[styles.button, { backgroundColor: theme.primary }]}
				>
					<Text style={styles.buttonText}>Search</Text>
				</Pressable>
			</View>

			<ScrollView
				horizontal
				showsHorizontalScrollIndicator={false}
				keyboardShouldPersistTaps="handled"
				contentContainerStyle={styles.chips}
			>
				{chip("All", category === null, () => pickCategory(null))}
				{STORE_CATEGORIES.map((c) =>
					chip(c, category === c, () => pickCategory(c)),
				)}
			</ScrollView>

			<ScrollView
				horizontal
				showsHorizontalScrollIndicator={false}
				keyboardShouldPersistTaps="handled"
				contentContainerStyle={styles.chips}
			>
				{SORTS.map((s) =>
					chip(s.label, sort === s.value, () => pickSort(s.value)),
				)}
			</ScrollView>

			<TextInput
				style={inputStyle}
				placeholder="Max price in $ (optional)"
				placeholderTextColor={theme.textMuted}
				value={maxPrice}
				onChangeText={setMaxPrice}
				onSubmitEditing={() => search()}
				keyboardType="decimal-pad"
				accessibilityLabel="Max price in dollars"
			/>

			{error ? <Text style={styles.error}>{error}</Text> : null}
			{loading ? <ActivityIndicator color={theme.primary} /> : null}

			{searched && !loading ? (
				<View style={styles.header}>
					<Text style={{ color: theme.textMuted }}>
						{products.length}{" "}
						{products.length === 1 ? "result" : "results"}
						{source === "demo"
							? " from our sample catalog (not real listings)"
							: ""}
					</Text>
					<Text style={{ color: theme.text, fontWeight: "600" }}>
						Search this at a real store
					</Text>
					<ScrollView
						horizontal
						showsHorizontalScrollIndicator={false}
						contentContainerStyle={styles.chips}
					>
						{STORES.map((store) =>
							chip(`${store.name} ↗`, false, () =>
								open(
									store.url(
										encodeURIComponent(storeQuery(searched)),
									),
								),
							),
						)}
					</ScrollView>
				</View>
			) : null}
		</View>
	);

	const empty = loading || error ? undefined : searched ? (
		<Text style={{ color: theme.textMuted }}>
			Nothing found. Try fewer words, another category, or a higher price.
		</Text>
	) : (
		<View style={styles.header}>
			<Text style={{ color: theme.textMuted }}>Popular searches</Text>
			<View style={[styles.chips, { flexWrap: "wrap" }]}>
				{SUGGESTIONS.map((s) => chip(s, false, () => pickSuggestion(s)))}
			</View>
		</View>
	);

	return (
		<FlatList
			style={{ backgroundColor: theme.background }}
			contentContainerStyle={styles.page}
			keyboardShouldPersistTaps="handled"
			data={[...products, ...similar]}
			keyExtractor={(product) => product.id}
			ListHeaderComponent={header}
			ListEmptyComponent={empty}
			renderItem={({ item, index }) => {
				const isAdded = added.includes(item.id);
				const card = (
					<View
						style={[
							styles.item,
							{
								backgroundColor: theme.surface,
								borderColor: theme.border,
							},
						]}
					>
						{item.image_url ? (
							<Image
								source={{ uri: item.image_url }}
								style={styles.image}
								resizeMode="contain"
							/>
						) : (
							<View style={[styles.image, styles.noImage]}>
								<Text style={{ fontSize: 28 }}>👕</Text>
							</View>
						)}
						<View style={{ flex: 1 }}>
							<Text
								style={[styles.itemTitle, { color: theme.text }]}
								numberOfLines={2}
							>
								{item.title}
							</Text>
							<Text style={{ color: theme.textMuted }}>
								{[item.brand, item.store]
									.filter(Boolean)
									.join(" • ")}
							</Text>
							<Text style={[styles.price, { color: theme.text }]}>
								{formatPrice(item.price)}
							</Text>
							<View style={styles.actions}>
								{item.url ? (
									<Pressable onPress={() => open(item.url!)}>
										<Text style={{ color: theme.primary }}>
											View listing
										</Text>
									</Pressable>
								) : null}
								<Pressable
									disabled={isAdded || adding !== null}
									onPress={() => addToWardrobe(item)}
								>
									<Text
										style={{
											color: isAdded
												? theme.textMuted
												: theme.primary,
										}}
									>
										{isAdded
											? "✓ Added to wardrobe"
											: adding === item.id
												? "Adding..."
												: "+ Add to wardrobe"}
									</Text>
								</Pressable>
							</View>
						</View>
					</View>
				);
				// The similar items come right after the matches, so the first one gets a heading.
				if (index !== products.length) return card;
				return (
					<View style={styles.header}>
						<Text style={[styles.subheading, { color: theme.text }]}>
							{products.length
								? "Similar items in other colors"
								: "None in that color, but these are similar"}
						</Text>
						{card}
					</View>
				);
			}}
		/>
	);
}

const styles = StyleSheet.create({
	page: { padding: 16, gap: 12, paddingBottom: 40 },
	header: { gap: 12 },
	heading: { fontSize: 26, fontWeight: "700" },
	subheading: { fontSize: 18, fontWeight: "600", marginTop: 6 },
	tabs: {
		flexDirection: "row",
		borderWidth: 1,
		borderRadius: 10,
		padding: 3,
		gap: 3,
	},
	tab: {
		flex: 1,
		alignItems: "center",
		paddingVertical: 9,
		borderRadius: 8,
	},
	searchRow: { flexDirection: "row", gap: 8 },
	input: { borderWidth: 1, borderRadius: 8, padding: 12, fontSize: 15 },
	button: {
		paddingHorizontal: 16,
		borderRadius: 8,
		alignItems: "center",
		justifyContent: "center",
	},
	buttonText: { color: "#fff", fontWeight: "700" },
	chips: { flexDirection: "row", gap: 8 },
	chip: {
		borderWidth: 1,
		borderRadius: 18,
		paddingHorizontal: 14,
		paddingVertical: 8,
	},
	item: {
		borderWidth: 1,
		borderRadius: 10,
		padding: 12,
		flexDirection: "row",
		gap: 12,
		alignItems: "center",
	},
	image: {
		width: 84,
		height: 84,
		borderRadius: 8,
		backgroundColor: "#fff",
	},
	noImage: { alignItems: "center", justifyContent: "center" },
	itemTitle: { fontSize: 16, fontWeight: "600" },
	price: { fontSize: 15, fontWeight: "700", marginTop: 4 },
	actions: { flexDirection: "row", gap: 16, marginTop: 8, flexWrap: "wrap" },
	error: { color: "#b91c1c" },
});
