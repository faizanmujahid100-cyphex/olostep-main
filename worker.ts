import { missing } from "./lib/db";
import { wait } from "./lib/providers";
import { processNext } from "./lib/queue";
async function main() {
  const needed = missing().filter((k) => k !== "OPENROUTER_API_KEY");
  if (needed.length) throw new Error("Missing " + needed.join(", "));
  console.log("Scout worker ready");
  for (;;) {
    try {
      if (!(await processNext())) await wait(2000);
    } catch (e) {
      console.error(
        "Worker database error",
        e instanceof Error ? e.name : "Unknown",
      );
      await wait(10000);
    }
  }
}
void main();
