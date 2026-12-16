import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// stryt.in is served by Azure Static Web Apps from public/staticwebapp.config.json. vercel.json stays while the Vercel
// project is the rollback target, so the two must agree on headers, redirects and the pre-rendered legal pages.
const ROOT = path.resolve(__dirname, "..");
const readJson = (rel: string) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));

type VercelConfig = {
  headers: { source: string; headers: { key: string; value: string }[] }[];
  redirects: { source: string; destination: string }[];
  rewrites: { source: string; destination: string }[];
};
type AzureConfig = {
  routes: { route: string; rewrite?: string; redirect?: string; statusCode?: number; headers?: Record<string, string> }[];
  navigationFallback: { rewrite: string; exclude: string[] };
  globalHeaders: Record<string, string>;
};

const vercel = readJson("vercel.json") as VercelConfig;
const azure = readJson("public/staticwebapp.config.json") as AzureConfig;
const route = (path_: string) => azure.routes.find((r) => r.route === path_);

describe("Azure Static Web Apps configuration", () => {
  it("sends the same security headers as vercel.json", () => {
    const catchAll = vercel.headers.find((h) => h.source === "/(.*)");
    expect(catchAll).toBeDefined();
    for (const { key, value } of catchAll!.headers) {
      expect(azure.globalHeaders[key], key).toBe(value);
    }
    expect(azure.globalHeaders["Strict-Transport-Security"]).toBe("max-age=63072000");
  });

  it("serves every pre-rendered legal page at its clean URL", () => {
    const legal = vercel.rewrites.filter((r) => r.source.startsWith("/legal/"));
    expect(legal.length).toBeGreaterThanOrEqual(12);
    for (const { source, destination } of legal) {
      expect(route(source)?.rewrite, source).toBe(destination);
    }
  });

  it("keeps the /stryt.apk download redirect", () => {
    const apk = vercel.redirects.find((r) => r.source === "/stryt.apk");
    expect(route("/stryt.apk")?.redirect).toBe(apk?.destination);
  });

  it("falls back to the app for client-side routes but not for built files", () => {
    expect(azure.navigationFallback.rewrite).toBe("/index.html");
    for (const excluded of ["/.well-known/*", "/assets/*", "/sw.js", "/version.json", "/manifest.webmanifest"]) {
      expect(azure.navigationFallback.exclude).toContain(excluded);
    }
  });

  it("caches hashed assets forever and revalidates everything else", () => {
    expect(azure.globalHeaders["Cache-Control"]).toBe("public, max-age=0, must-revalidate");
    expect(route("/assets/*")?.headers?.["Cache-Control"]).toBe("public, max-age=31536000, immutable");
    expect(route("/.well-known/assetlinks.json")?.headers?.["Cache-Control"]).toBe("public, max-age=300, must-revalidate");
  });

  it("switches off Azure's built-in sign-in providers", () => {
    // A wildcard route does not match these reserved paths, so each provider is listed.
    for (const provider of ["aad", "github"]) {
      expect(route(`/.auth/login/${provider}`)?.statusCode, provider).toBe(404);
    }
  });

  it("deploys the built site from main only", () => {
    const workflow = fs.readFileSync(path.join(ROOT, ".github/workflows/web-deploy.yml"), "utf8");
    expect(workflow).toContain("uses: ./.github/workflows/ci.yml");
    expect(workflow).toMatch(/needs: verify\r?\n +if: github\.ref == 'refs\/heads\/main'/);
    expect(workflow).toContain("app_location: dist");
    expect(workflow).toContain("VITE_API_URL=https://stryt.in");
  });
});
