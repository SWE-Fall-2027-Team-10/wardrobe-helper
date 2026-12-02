// Community: outfits that people have marked Public on the Outfits screen, newest first.
import { useCallback, useRef, useState } from "react";
import {
	ActivityIndicator,
	FlatList,
	Image,
	Pressable,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { useTheme } from "../../themes/ThemeContext";
import { api, errorMessage, FeedOutfit } from "../../lib/api";

export default function CommunityScreen() {
	const theme = useTheme();
	const [outfits, setOutfits] = useState<FeedOutfit[]>([]);
	const [nextBefore, setNextBefore] = useState<number | null>(null); // null: nothing older to load
	const [loading, setLoading] = useState(true);
	const [refreshing, setRefreshing] = useState(false);
	const [loadingMore, setLoadingMore] = useState(false);
	const [error, setError] = useState("");

	// Counts reloads so a slow, older answer can't replace or add to newer results.
	const latestLoad = useRef(0);

	const load = useCallback(async () => {
		const id = ++latestLoad.current;
		try {
			const page = await api.sharing.feed();
			if (id !== latestLoad.current) return;
			setOutfits(page.outfits);
			setNextBefore(page.next_before);
			setError("");
		} catch (e) {
			if (id === latestLoad.current) setError(errorMessage(e));
		} finally {
			if (id === latestLoad.current) {
				setLoading(false);
				setRefreshing(false);
				setLoadingMore(false);
			}
		}
	}, []);

	useFocusEffect(
		useCallback(() => {
			void load();
		}, [load]),
	);

	const refresh = () => {
		setRefreshing(true);
		void load();
	};

	const loadMore = async () => {
		if (nextBefore === null || loadingMore) return;
		const id = latestLoad.current;
		setLoadingMore(true);
		try {
			const page = await api.sharing.feed(nextBefore);
			if (id !== latestLoad.current) return;
			setOutfits((old) => [...old, ...page.outfits]);
			setNextBefore(page.next_before);
		} catch (e) {
			if (id === latestLoad.current) setError(errorMessage(e));
		} finally {
			if (id === latestLoad.current) setLoadingMore(false);
		}
	};

	return (
		<FlatList
			style={{ backgroundColor: theme.background }}
			contentContainerStyle={styles.page}
			data={outfits}
			keyExtractor={(outfit) => String(outfit.share_id)}
			refreshing={refreshing}
			onRefresh={refresh}
			ListHeaderComponent={
				<View style={styles.header}>
					<Text style={{ color: theme.textMuted }}>
						Outfits people have shared. To share yours, open Outfits and
						tap Public.
					</Text>
					{error ? <Text style={styles.error}>{error}</Text> : null}
					{loading ? <ActivityIndicator color={theme.primary} /> : null}
				</View>
			}
			ListEmptyComponent={
				loading || error ? undefined : (
					<Text style={{ color: theme.textMuted }}>
						No one has shared an outfit yet. Be the first!
					</Text>
				)
			}
			ListFooterComponent={
				nextBefore !== null ? (
					<Pressable
						disabled={loadingMore}
						onPress={loadMore}
						accessibilityRole="button"
						style={[styles.more, { borderColor: theme.border }]}
					>
						<Text style={{ color: theme.primary, fontWeight: "600" }}>
							{loadingMore ? "Loading..." : "Show more"}
						</Text>
					</Pressable>
				) : undefined
			}
			renderItem={({ item: outfit }) => (
				<View
					style={[
						styles.card,
						{
							backgroundColor: theme.surface,
							borderColor: theme.border,
						},
					]}
				>
					<Text style={{ color: theme.textMuted }}>
						{outfit.is_mine ? "You" : outfit.owner_name}
					</Text>
					<Text style={[styles.title, { color: theme.text }]}>
						{outfit.outfit_name}
					</Text>
					{outfit.description ? (
						<Text style={{ color: theme.text }}>
							{outfit.description}
						</Text>
					) : null}
					{outfit.items.map((item) => (
						<View key={item.clothing_id} style={styles.item}>
							{item.image_url ? (
								<Image
									source={{ uri: item.image_url }}
									style={styles.image}
								/>
							) : (
								<View
									style={[
										styles.image,
										styles.noImage,
										{ borderColor: theme.border },
									]}
								>
									<Text style={{ fontSize: 20 }}>👕</Text>
								</View>
							)}
							<View style={{ flex: 1 }}>
								<Text style={{ color: theme.text }}>{item.name}</Text>
								<Text style={{ color: theme.textMuted }}>
									{[item.category, item.color, item.brand]
										.filter(Boolean)
										.join(" • ")}
								</Text>
							</View>
						</View>
					))}
				</View>
			)}
		/>
	);
}

const styles = StyleSheet.create({
	page: { padding: 16, gap: 12, paddingBottom: 40 },
	header: { gap: 12 },
	card: { borderWidth: 1, borderRadius: 12, padding: 14, gap: 10 },
	title: { fontSize: 18, fontWeight: "600" },
	item: { flexDirection: "row", alignItems: "center", gap: 10 },
	image: { width: 52, height: 52, borderRadius: 8 },
	noImage: { alignItems: "center", justifyContent: "center", borderWidth: 1 },
	more: { borderWidth: 1, borderRadius: 8, padding: 13, alignItems: "center" },
	error: { color: "#b91c1c" },
});
