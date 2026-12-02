import * as SecureStore from "expo-secure-store";
import { apiRequest } from "./api";

const TOKEN_KEY = "putpath_access_token";
const PROFILE_CACHE_KEY = "putpath_profile_cache";

export type UserProfile = {
  id: string;
  email: string;
  name?: string;
  age?: number | null;
  heightCm?: number | null;
  weightKg?: number | null;
  goal?: string | null;
};

type AuthResponse = {
  accessToken: string;
  user: UserProfile;
};
async function cacheProfile(profile: UserProfile): Promise<void> {
  await SecureStore.setItemAsync(PROFILE_CACHE_KEY, JSON.stringify(profile)).catch(() => {});
}
export async function getCachedProfile(): Promise<UserProfile | null> {
  try {
    const raw = await SecureStore.getItemAsync(PROFILE_CACHE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as UserProfile;
    return value && typeof value.id === "string" && typeof value.email === "string" ? value : null;
  } catch { return null; }
}

export async function registerAccount(input: {
  name: string;
  email: string;
  password: string;
}): Promise<UserProfile> {
  const result = await apiRequest<AuthResponse>("/auth/register", {
    method: "POST",
    body: JSON.stringify(input),
  });
  await SecureStore.setItemAsync(TOKEN_KEY, result.accessToken);
  await cacheProfile(result.user);
  return result.user;
}

export async function loginAccount(input: {
  email: string;
  password: string;
}): Promise<UserProfile> {
  const result = await apiRequest<AuthResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify(input),
  });
  await SecureStore.setItemAsync(TOKEN_KEY, result.accessToken);
  await cacheProfile(result.user);
  return result.user;
}

export async function getSavedToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function logoutAccount(): Promise<void> {
  await Promise.all([SecureStore.deleteItemAsync(TOKEN_KEY), SecureStore.deleteItemAsync(PROFILE_CACHE_KEY)]);
}

export async function getMyProfile(token: string): Promise<UserProfile> {
  const profile = await apiRequest<UserProfile>("/users/me", {
    headers: { Authorization: `Bearer ${token}` },
  });
  await cacheProfile(profile);
  return profile;
}

export async function saveMyProfile(
  token: string,
  input: {
    name: string;
    age: number | null;
    heightCm: number | null;
    weightKg: number | null;
    goal: string;
  },
): Promise<UserProfile> {
  const profile = await apiRequest<UserProfile>("/users/me", {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(input),
  });
  await cacheProfile(profile);
  return profile;
}