import { cookies } from "next/headers";
import { sessionUsername } from "../lib/auth";
export const cookieName = "scout_session";
export async function currentUser() {
  return sessionUsername((await cookies()).get(cookieName)?.value);
}
