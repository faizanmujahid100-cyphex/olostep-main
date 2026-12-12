// Use the most specific applicable public robots.txt path rule.
export function allowed(url: string, policy: string) {
  const target = new URL(url);
  const path = target.pathname + target.search;
  let applies = false,
    hasRules = false,
    best = -1,
    permitted = true;
  for (const line of policy.split(/\r?\n/)) {
    const [key, ...rest] = line.split("#")[0].split(":");
    const field = key.trim().toLowerCase(),
      value = rest.join(":").trim();
    if (field === "user-agent") {
      if (hasRules) applies = false;
      hasRules = false;
      applies ||= ["*", "olostep", "cyphexscout"].includes(value.toLowerCase());
    } else if (field === "allow" || field === "disallow") {
      hasRules = true;
      if (!applies || !value) continue;
      const exact = value.endsWith("$");
      const parts = (exact ? value.slice(0, -1) : value).split("*");
      if (!path.startsWith(parts[0])) continue;
      let index = parts[0].length;
      const matched = parts.slice(1).every((part, i) => {
        const pos =
          exact && i === parts.length - 2
            ? path.length - part.length
            : path.indexOf(part, index);
        if (pos < index || !path.startsWith(part, pos)) return false;
        index = pos + part.length;
        return true;
      });
      if (!matched || (exact && index !== path.length)) continue;
      const length = parts.join("").length;
      if (length > best || (length === best && field === "allow")) {
        best = length;
        permitted = field === "allow";
      }
    }
  }
  return permitted;
}
