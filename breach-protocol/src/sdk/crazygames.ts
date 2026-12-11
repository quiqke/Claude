// Thin wrapper over CrazyGames SDK v3. Safe no-ops when the SDK is unavailable (local dev).
/* eslint-disable @typescript-eslint/no-explicit-any */
let sdk: any = null;
const w = window as any;
const loadScript = (src: string) => new Promise<void>((res, rej) => {
  const s = document.createElement('script');
  s.src = src; s.onload = () => res(); s.onerror = () => rej(new Error('sdk'));
  document.head.appendChild(s);
});
const timeout = (ms: number) => new Promise<void>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms));

export const CG = {
  get active() { return !!sdk; },
  async init(): Promise<void> {
    try {
      await Promise.race([loadScript('https://sdk.crazygames.com/crazygames-sdk-v3.js'), timeout(2500)]);
      if (w.CrazyGames?.SDK) { await w.CrazyGames.SDK.init(); sdk = w.CrazyGames.SDK; }
    } catch { sdk = null; }
  },
  loadingStart() { try { sdk?.game.loadingStart(); } catch { /* ignore */ } },
  loadingStop() { try { sdk?.game.loadingStop(); } catch { /* ignore */ } },
  gameplayStart() { try { sdk?.game.gameplayStart(); } catch { /* ignore */ } },
  gameplayStop() { try { sdk?.game.gameplayStop(); } catch { /* ignore */ } },
  happyTime() { try { sdk?.game.happytime(); } catch { /* ignore */ } },
  /** Resolves true when the player watched the ad to the end (or no SDK is present in dev). */
  showRewardedAd(onStart?: () => void, onEnd?: () => void): Promise<boolean> {
    if (!sdk) return Promise.resolve(true);
    return new Promise((resolve) => {
      try {
        sdk.ad.requestAd('rewarded', {
          adStarted: () => onStart?.(),
          adFinished: () => { onEnd?.(); resolve(true); },
          adError: () => { onEnd?.(); resolve(false); },
        });
      } catch { resolve(false); }
    });
  },
};
