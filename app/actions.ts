"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db, databaseMessage } from "../lib/db";
import { register, login, lifetime, revoke } from "../lib/auth";
import { cookieName } from "./session";
export async function signIn(_state: string, form: FormData) {
  const input = z
    .object({
      username: z.string().trim().min(1).max(64),
      password: z.string().min(1).max(128),
    })
    .safeParse({
      username: form.get("username"),
      password: form.get("password"),
    });
  if (!input.success) return "Enter your username and password.";
  try {
    if (!process.env.DATABASE_URL)
      return "DATABASE_URL is missing from the app environment.";
    if (!db.owner || !db.session)
      return "The running Prisma client is outdated. Restart Scout after running npx prisma generate.";
    const result = await login(input.data.username, input.data.password);
    if (!result.token) return result.error ?? "Sign-in failed.";
    const secure =
      !!process.env.VERCEL ||
      (await headers()).get("x-forwarded-proto") === "https";
    (await cookies()).set(cookieName, result.token, {
      httpOnly: true,
      secure,
      sameSite: "lax",
      maxAge: lifetime,
      path: "/",
    });
  } catch (e) {
    const failure = e as { code?: string; errorCode?: string };
    const code = failure?.code || failure?.errorCode || "";
    console.error(
      "Sign-in failed",
      /^P\d{4}$/.test(code) ? code : "unknown",
      e instanceof Error ? e.name : "Error",
    );
    if (code === "P2021" || code === "P2022")
      return "Sign-in tables are missing. Run npm run auth:init in the project folder.";
    if (code === "P2024" || code === "P1002")
      return "Database connection timed out. Please retry.";
    if (
      /^P\d{4}$/.test(code) ||
      (e instanceof Error && e.name.startsWith("Prisma"))
    )
      return databaseMessage(e);
    return "Sign-in failed. Check the Scout server logs.";
  }
  redirect("/");
}
export async function signOut() {
  const jar = await cookies();
  const token = jar.get(cookieName)?.value;
  if (token)
    await revoke(token).catch(() =>
      console.error("Could not revoke the database session during sign-out."),
    );
  jar.delete(cookieName);
  redirect("/login");
}

export async function signUp(_state: string, form: FormData) {
  const data = z
    .object({
      username: z.string().trim().toLowerCase().max(32),
      password: z.string().max(128),
    })
    .safeParse(Object.fromEntries(form));
  if (!data.success) return "Enter a username and password.";
  const { username, password } = data.data;
  if (password !== form.get("confirm")) return "Passwords do not match.";
  try {
    const error = await register(username, password);
    if (error) return error;
  } catch (e) {
    if ((e as { code?: string }).code === "P2002")
      return "That username is already in use.";
    return "Registration unavailable. Please try again later.";
  }
  return signIn("", form);
}
