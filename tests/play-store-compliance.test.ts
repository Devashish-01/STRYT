import fs from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "..");

function walkTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkTsFiles(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) results.push(full);
  }
  return results;
}

describe("Play Store compliance guardrails", () => {
  let appSources: { rel: string; content: string }[];

  beforeAll(async () => {
    const files = walkTsFiles(path.join(ROOT, "src"));
    appSources = await Promise.all(files.map(async (file) => ({
      rel: path.relative(ROOT, file).replace(/\\/g, "/"),
      content: await fs.promises.readFile(file, "utf8"),
    })));
  }, 60_000);

  it("gates every direct APK download reference in src/ behind !Capacitor.isNativePlatform()", () => {
    const offenders: string[] = [];

    for (const { rel, content } of appSources) {
      if (rel === "src/lib/apkDownload.ts") continue;
      if (!content.includes("APK_DOWNLOAD_URL")) continue;
      if (!content.includes("!Capacitor.isNativePlatform()")) {
        offenders.push(rel);
      }
    }

    expect(offenders).toEqual([]);
  });

  it("never renders Vercel Web Analytics or SpeedInsights on native platforms", () => {
    const mainSrc = fs.readFileSync(path.join(ROOT, "src/main.tsx"), "utf8");
    expect(mainSrc).toContain("!Capacitor.isNativePlatform()");
    expect(mainSrc).toMatch(/!Capacitor\.isNativePlatform\(\)[\s\S]*<Analytics\s*\/>/);
    expect(mainSrc).toMatch(/!Capacitor\.isNativePlatform\(\)[\s\S]*<SpeedInsights\s*\/>/);
  });

  it("removes client-side live delivery coordinate broadcast and subscription channels", () => {
    const offenders: string[] = [];
    for (const { rel, content } of appSources) {
      if (
        content.includes("delivery_track:") ||
        content.includes("broadcastLivePosition") ||
        content.includes("subscribeLivePosition")
      ) {
        offenders.push(rel);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("does not overstate HTTPS/TLS as end-to-end encryption or overpromise hand-over code exclusivity", () => {
    const targets = [
      "archive/playstore-assets/metadata/APP_TITLE_AND_DESCRIPTIONS_EN.txt",
      "archive/docs/launch/play-console/STORE_LISTING.md",
      "src/screens/auth/PhoneEntry.tsx",
    ];
    for (const rel of targets) {
      const text = fs.readFileSync(path.join(ROOT, rel), "utf8");
      expect(text).not.toMatch(/end-to-end/i);
      expect(text).not.toContain("only the person who has the code receives it");
    }
  });

  it("keeps Play-required Android manifest and Capacitor production settings intact", () => {
    const manifest = fs.readFileSync(path.join(ROOT, "android/app/src/main/AndroidManifest.xml"), "utf8");
    expect(manifest).toContain('android:allowBackup="false"');
    expect(manifest).toContain('android:fullBackupContent="false"');
    expect(manifest).not.toContain('<uses-permission android:name="android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS"');
    expect(manifest).toContain('android:name="android.hardware.camera" android:required="false"');
    expect(manifest).toContain('android:name="android.hardware.location.gps" android:required="false"');

    const capConfig = fs.readFileSync(path.join(ROOT, "capacitor.config.ts"), "utf8");
    expect(capConfig).toContain("webContentsDebuggingEnabled: false");
    expect(capConfig).toContain("autoUpdate: isIosSync ? 'atBackground' : false");
  });

  it("builds signed candidate artifacts with production publishing limited to main", () => {
    const workflow = fs.readFileSync(path.join(ROOT, ".github/workflows/android-release.yml"), "utf8");
    expect(workflow).toContain("'codex/public-release-*'");
    expect(workflow).toContain("name: stryt-candidate-apk");
    expect(workflow).toMatch(/name: Upload APK to Supabase Storage\r?\n +if: github\.ref == 'refs\/heads\/main'/);
    expect(workflow).toMatch(/name: Publish to GitHub Release\r?\n +if: github\.ref == 'refs\/heads\/main'/);
  });
});
