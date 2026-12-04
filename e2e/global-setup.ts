import { chromium } from "@playwright/test";

import { launchOptions } from "./launch";

interface Probe {
  connected: boolean;
  candidates: string[];
  states: string[];
}

/**
 * Two peer connections in one page, wired together by hand, exchanging a
 * message over a data channel. This is the smallest thing every scenario
 * relies on, so if it fails the machine (not the app) is the problem.
 */
async function probe(): Promise<Probe> {
  const candidates: string[] = [];
  const states: string[] = [];
  const a = new RTCPeerConnection();
  const b = new RTCPeerConnection();
  for (const [pc, other, tag] of [
    [a, b, "A"],
    [b, a, "B"],
  ] as const) {
    pc.onicecandidate = (e) => {
      if (!e.candidate) return;
      candidates.push(e.candidate.candidate.split(" ").slice(4, 8).join(" "));
      void other.addIceCandidate(e.candidate);
    };
    pc.oniceconnectionstatechange = () =>
      states.push(`${tag}:${pc.iceConnectionState}`);
  }

  const channel = a.createDataChannel("probe");
  const delivered = new Promise<boolean>((resolve) => {
    b.ondatachannel = (e) => {
      e.channel.onmessage = () => resolve(true);
    };
    channel.onopen = () => channel.send("ping");
    setTimeout(() => resolve(false), 10_000);
  });

  await a.setLocalDescription(await a.createOffer());
  await b.setRemoteDescription(a.localDescription as RTCSessionDescription);
  await b.setLocalDescription(await b.createAnswer());
  await a.setRemoteDescription(b.localDescription as RTCSessionDescription);

  const connected = await delivered;
  a.close();
  b.close();
  return { connected, candidates, states };
}

function explain({ candidates, states }: Probe): string {
  const why =
    candidates.length === 0
      ? [
          "Chromium found no network address to use for WebRTC, so two browsers on",
          "this machine cannot reach each other. Are you offline, or on an isolated",
          "network? The tests connect browsers through the machine's own address.",
        ]
      : [
          `Chromium found addresses (${[...new Set(candidates)].slice(0, 3).join(", ")}) but the two`,
          'peers could not connect. On macOS this is usually the "Local Network"',
          "permission: System Settings > Privacy & Security > Local Network, allow",
          '"Chromium" / "Google Chrome for Testing" (the prompt may have appeared once',
          "and been dismissed). A VPN or firewall that blocks local traffic does the same.",
        ];
  return [
    "",
    "End-to-end preflight failed: WebRTC cannot connect two peers on this machine.",
    ...why,
    `ICE states seen: ${states.join(", ") || "none"}`,
    "This is an environment problem, not an app bug. Fix it and rerun, or set",
    "E2E_SKIP_PREFLIGHT=1 to run the scenarios anyway.",
    "",
  ].join("\n");
}

export default async function globalSetup() {
  if (process.env.E2E_SKIP_PREFLIGHT) return;
  const browser = await chromium.launch(launchOptions);
  try {
    const page = await browser.newPage();
    const result = await page.evaluate(probe);
    if (!result.connected) throw new Error(explain(result));
  } finally {
    await browser.close();
  }
}
