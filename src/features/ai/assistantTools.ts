export type Mode =
  | "customer"
  | "business"
  | "provider"
  | "newBusiness"
  | "newProvider";
export interface Draft {
  period?: string;
  filter?: string;
  price?: string;
  address?: string;
  city?: string;
  pin?: string;
  radius?: string;
  hours?: string;
  suggestions?: string;
  answer: string;
  action: string;
  name: string;
  description: string;
  category: string;
  items: string;
  query: string;
}

export function readDraft(value: unknown): Draft {
  const data = value as Draft;
  if (
    !data ||
    ![
      data.answer,
      data.action,
      data.name,
      data.description,
      data.category,
      data.items,
      data.query,
    ].every((x) => typeof x === "string" && x.length <= 6000)
  ) throw Error("AI_RESPONSE");
  for (
    const key of [
      "period",
      "filter",
      "price",
      "address",
      "city",
      "pin",
      "radius",
      "hours",
      "suggestions",
    ] as const
  ) {
    const field = data[key];
    if (
      field !== undefined && (typeof field !== "string" || field.length > 3000)
    ) throw Error("AI_RESPONSE");
  }
  return data;
}

// The model never supplies a route, entity id, customer id or mutation payload.
export function destination(
  d: Pick<Draft, "action" | "query">,
  mode: Mode,
  id?: string,
) {
  const seller = mode === "business" || mode === "provider";
  if (seller && (!id || !/^[\w-]+$/.test(id))) return;
  const base = seller ? "/" + mode + "/" + id + "/manage" : "";
  const bookings = seller
    ? base + (mode === "business" ? "/appointments" : "/jobs")
    : "/appointments";
  switch (d.action) {
    case "business":
      return "/onboard/business";
    case "provider":
      return "/onboard/provider";
    case "orders":
      return seller ? bookings : "/orders";
    case "appointments":
      return bookings;
    case "visits":
      return base + "/visits";
    case "notifications":
      return "/notifications";
    case "support":
      return "/support";
    case "dashboard":
      return base || undefined;
    case "earnings":
      return seller
        ? base + (mode === "provider" ? "/money" : "/payments")
        : undefined;
    case "inventory":
    case "reviews":
    case "settings":
      return seller ? base + "/" + d.action : undefined;
    case "availability":
      return seller
        ? base + (mode === "provider" ? "/availability" : "/hours")
        : undefined;
    case "catalog":
      return seller ? base + "/catalog" : undefined;
    case "search":
      return "/search";
  }
}

export async function encodePhoto(file: File) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 8000000) {
    throw Error("PHOTO");
  }
  const image = await createImageBitmap(file);
  try {
    const ratio = Math.min(1, 1152 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * ratio));
    canvas.height = Math.max(1, Math.round(image.height * ratio));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("PHOTO");
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL("image/jpeg", 0.74).split(",")[1];
    if (!data || data.length > 650000) throw Error("PHOTO");
    return data;
  } finally {
    image.close();
  }
}
