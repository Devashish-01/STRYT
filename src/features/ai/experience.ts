import type { Draft, Mode } from "./assistantTools";

// Version this key whenever the information sent for processing changes.
export function consentPreference(account: string, grant?: boolean) {
  const key = "stryt.ai.consent.v2." + account;
  try {
    if (grant === false) localStorage.removeItem(key);
    if (grant === true) localStorage.setItem(key, "yes");
    return localStorage.getItem(key) === "yes";
  } catch {
    return grant === true;
  }
}

export const suggestions: Record<Mode, string[]> = {
  customer: ["find", "bookings", "start"],
  business: ["orders", "earnings", "menu"],
  provider: ["schedule", "earnings", "offer"],
  newBusiness: ["shop", "cafe", "setup"],
  newProvider: ["cook", "electric", "setup"],
};
export const overview = (question: string) =>
  /^(?:(?:hi|hello)[,\s]+)?(?:help|what (?:can|do) (?:i|you|we) (?:do|use)(?: (?:here|in|on|with|for|to|this|the|app|it|stryt|ai|me|all))*|what (?:is|s) stryt(?: ai)?|how (?:does|do) (?:stryt|i) (?:work|use stryt)|(?:main |mai )?kya (?:kya )?kar sakta (?:hu|hoon)|मैं क्या कर सकता हूँ|मी काय करू शकतो)[?!.\s]*$/iu
    .test(question.trim().replace(/\s+/g, " "));
export function guideDraft(text: string): Draft {
  return {
    action: "none",
    answer: text,
    category: "",
    description: "",
    items: "",
    name: "",
    query: "",
  };
}
export function paragraphs(text: string) {
  // Model responses sometimes collapse numbered steps into one line.
  // Require an actual sequence so prices, dates and quantities are preserved.
  const steps = /(?:^|\s)1\.\s+.+\s2\.\s+/s.test(text)
    ? text.replace(/\s+([1-9]\.\s+)/g, "\n$1")
    : text;
  return steps.split(/\n+/).map((l) =>
    l.trim().replace(/^#{1,6}\s+/, "").replace(/^[-*]\s+/, "• ").replace(
      /\*\*([^*]+)\*\*/g,
      "$1",
    )
  ).filter(Boolean);
}
