import * as SecureStore from "expo-secure-store";
import { apiRequest } from "./api";

const TOKEN_KEY = "putpath_access_token";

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
  return result.user;
}

export async function getSavedToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function logoutAccount(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

export async function getMyProfile(token: string): Promise<UserProfile> {
  return apiRequest<UserProfile>("/users/me", {
    headers: { Authorization: `Bearer ${token}` },
  });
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
  return apiRequest<UserProfile>("/users/me", {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(input),
  });
}