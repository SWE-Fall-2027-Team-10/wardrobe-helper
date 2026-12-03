// Who is logged in, plus sign in / sign out. Any screen can use: const { user, signIn, signOut, refreshUser, updateProfile } = useAuth();
// This file gives functionality to the AuthContext, which is used by the app to manage user authentication. 
// It provides the current user, signIn and signOut functions, and checks for a saved session on startup.
import {
	createContext,
	useContext,
	useEffect,
	useCallback,
	useState,
	ReactNode,
} from "react";
import { View, ActivityIndicator } from "react-native";
import { api, clearToken, getToken, ApiError, User, ProfileUpdate } from "./lib/api";

type AuthContextValue = {
	user: User | null; // null = logged out
	showWelcome: boolean;
	dismissWelcome: () => void;
	// Resolves to a message (and stays logged out) when two-factor sign-in needs the emailed code:
	// call again with the code. Resolves to null once logged in.
	signIn: (email: string, password: string, code?: string) => Promise<string | null>;
	signOut: () => Promise<void>;
	refreshUser: () => Promise<void>; // re-fetch the user from the server, e.g. after verifying
	deleteAccount: (password: string) => Promise<void>; // deletes the account, then shows the login screen
	updateProfile: (changes: ProfileUpdate) => Promise<User>; // saves profile fields; throws with the server's message on bad input
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

// gets the auth token for the user session
export const useAuth = () => {
	const auth = useContext(AuthContext);
	if (!auth) {
		throw new Error("useAuth must be used within an AuthProvider");
	}
	return auth;
};

// Provides authentication context to the app
export function AuthProvider({ children }: { children: ReactNode }) {
	const [user, setUser] = useState<User | null>(null);
	const [showWelcome, setShowWelcome] = useState(false);
	const [checkingSession, setCheckingSession] = useState(true);

	// On startup, if a token was saved from an earlier login, ask the server who it belongs to.
	useEffect(() => {
		(async () => {
			try {
				if (await getToken()) {
					setUser(await api.me());
				}
			} catch (e) {
				// Expired or invalid session: forget the token so the login screen shows.
				if (e instanceof ApiError && e.status === 401)
					await clearToken();
			} finally {
				setCheckingSession(false);
			}
		})();
	}, []);

	const signIn = async (email: string, password: string, code?: string) => {
		const result = await api.login(email, password, code);
		if ("twoFactorRequired" in result) return result.message;
		setUser(result.user);
		setShowWelcome(true);
		return null;
	};

	// Asks the server for the latest user. VerificationScreen calls this after /verify succeeds:
	// user.verified becomes true, which makes App.tsx switch from the verification screen to the main tabs.
	const refreshUser = async () => {
		setUser(await api.me());
	};

	const signOut = async () => {
		try {
			await api.logout();
		} catch {
			// Token is cleared locally either way; nothing else to do.
		}
		setUser(null);
		setShowWelcome(false);
	};

	// Throws (and keeps the user logged in) if the server refuses, e.g. a wrong password.
	const deleteAccount = async (password: string) => {
		await api.deleteAccount(password);
		setUser(null);
		setShowWelcome(false);
	};

	// Saves to the server, then swaps in the updated user so every screen sees the new name/measurements.
	const updateProfile = async (changes: ProfileUpdate) => {
		const { user: updated } = await api.updateProfile(changes);
		setUser(updated);
		return updated;
	};

	const dismissWelcome = useCallback(() => setShowWelcome(false), []);

	if (checkingSession) {
		// Avoids flashing the login screen while the saved session is checked
		return (
			<View
				style={{
					flex: 1,
					justifyContent: "center",
					alignItems: "center",
				}}
			>
				<ActivityIndicator />
			</View>
		);
	}

	return (
		<AuthContext.Provider value={{ user, showWelcome, dismissWelcome, signIn, signOut, refreshUser, deleteAccount, updateProfile }}>
			{children}
		</AuthContext.Provider>
	);
}
