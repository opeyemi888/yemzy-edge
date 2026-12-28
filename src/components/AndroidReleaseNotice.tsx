import { useEffect, useState } from "react";

type ReleaseNotice = { versionCode: number; versionName: string; apkUrl: string };

export default function AndroidReleaseNotice() {
  const [release, setRelease] = useState<ReleaseNotice | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const ua = navigator.userAgent;
    const isAndroidChrome = /Android/i.test(ua) && /Chrome/i.test(ua) && !ua.includes("; wv");
    if (!isAndroidChrome) return;

    let active = true;
    fetch("https://api.github.com/repos/opeyemi888/yemzy-edge/releases/tags/android-latest", {
      headers: { Accept: "application/vnd.github+json" },
    })
      .then((response) => {
        if (!response.ok) throw new Error("Release feed unavailable");
        return response.json();
      })
      .then((data) => {
        const body = String(data.body || "");
        const codeMatch = body.match(/^versionCode=(\\d+)\\s*$/m);
        const nameMatch = body.match(/^versionName=(.+)$/m);
        const signingMatch = body.match(/^signing=(.+)$/m);
        if (signingMatch?.[1]?.trim() !== "stable") return;
        const apk = Array.isArray(data.assets)
          ? data.assets.find((asset: { name?: string }) => asset.name === "yemzy-edge-android.apk")
          : null;
        if (!active || !codeMatch || !apk?.browser_download_url) return;
        const versionCode = Number(codeMatch[1]);
        const seen = Number(window.localStorage.getItem("yemzy-edge-android-release-notice") || "0");
        if (versionCode <= seen) return;
        setRelease({ versionCode, versionName: nameMatch?.[1]?.trim() || "Latest", apkUrl: apk.browser_download_url });
        setVisible(true);
      })
      .catch(() => {
        // A release notice is optional; the website remains usable if GitHub is unavailable.
      });
    return () => { active = false; };
  }, []);

  if (!visible || !release) return null;
  const dismiss = () => {
    try { window.localStorage.setItem("yemzy-edge-android-release-notice", String(release.versionCode)); } catch {}
    setVisible(false);
  };

  return (
    <aside className="android-release-notice" role="status" aria-label="YEMZY EDGE Android update">
      <button className="android-release-close" type="button" aria-label="Dismiss update notice" onClick={dismiss}>×</button>
      <span className="android-release-kicker">YEMZY EDGE / ANDROID UPDATE</span>
      <strong>A newer Android app build is available.</strong>
      <span>Version {release.versionName}. Download the latest app build to get the newest Android improvements.</span>
      <a href={release.apkUrl} onClick={dismiss}>Download latest app <span aria-hidden="true">↗</span></a>
    </aside>
  );
}
