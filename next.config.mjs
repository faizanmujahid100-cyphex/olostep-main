import { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(import.meta.url);
let mapsInstalled = true;
try {
  require.resolve("@vis.gl/react-google-maps");
} catch {
  mapsInstalled = false;
}
const config = {
  experimental: { agentUpgrade: "security" },
  webpack(config) {
    if (!mapsInstalled)
      config.resolve.alias["./places-live$"] = path.resolve(
        "app/places-unavailable.jsx",
      );
    return config;
  },
};
export default config;
