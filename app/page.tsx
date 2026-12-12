import { redirect } from "next/navigation";
import { currentUser } from "./session";
import Workspace from "./workspace";
export default async function Home() {
  const username = await currentUser().catch(() => null);
  if (!username) redirect("/login");
  return <Workspace key={username} username={username} />;
}
