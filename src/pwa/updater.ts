import { useCallback, useEffect, useRef, useState } from 'react';

export type PwaUpdateStatus =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'update-ready'
  | 'updating'
  | 'offline'
  | 'unsupported';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export interface PwaUpdaterState {
  status: PwaUpdateStatus;
  online: boolean;
  currentVersion: string;
  availableVersion: string | null;
  lastCheckedAt: number | null;
  canInstall: boolean;
  swReady: boolean;
  checkForUpdate: () => Promise<void>;
  applyUpdate: () => void;
  promptInstall: () => Promise<void>;
}

const UPDATE_CHECK_INTERVAL_MS = 15 * 60 * 1000;

export function usePwaUpdater(onBeforeReload?: () => void): PwaUpdaterState {
  const currentVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';
  const currentBuildId = typeof __BUILD_ID__ !== 'undefined' ? __BUILD_ID__ : 'dev';

  const supported =
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    import.meta.env.PROD;

  const [status, setStatus] = useState<PwaUpdateStatus>(supported ? 'idle' : 'unsupported');
  const [online, setOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [availableVersion, setAvailableVersion] = useState<string | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null);
  const [canInstall, setCanInstall] = useState(false);
  const [swReady, setSwReady] = useState(false);

  const regRef = useRef<ServiceWorkerRegistration | null>(null);
  const installEventRef = useRef<BeforeInstallPromptEvent | null>(null);
  const reloadingRef = useRef(false);
  const onBeforeReloadRef = useRef(onBeforeReload);
  onBeforeReloadRef.current = onBeforeReload;

  const markWaitingWorker = useCallback((reg: ServiceWorkerRegistration) => {
    if (reg.waiting && navigator.serviceWorker.controller) {
      setStatus('update-ready');
      return true;
    }
    return false;
  }, []);

  const fetchRemoteVersion = useCallback(async (): Promise<{ version: string; buildId: string } | null> => {
    try {
      const res = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return null;
      const data = (await res.json()) as { version?: string; buildId?: string };
      if (!data?.version || !data?.buildId) return null;
      return { version: data.version, buildId: data.buildId };
    } catch {
      return null;
    }
  }, []);

  const checkForUpdate = useCallback(async () => {
    if (!supported) {
      setStatus('unsupported');
      return;
    }
    if (!navigator.onLine) {
      setStatus('offline');
      return;
    }

    setStatus((prev) => (prev === 'update-ready' ? 'update-ready' : 'checking'));
    let foundUpdate = false;

    try {
      const reg = regRef.current || (await navigator.serviceWorker.getRegistration('./'));
      if (reg) {
        regRef.current = reg;
        if (markWaitingWorker(reg)) {
          foundUpdate = true;
        } else {
          await reg.update().catch(() => undefined);
          if (markWaitingWorker(reg)) {
            foundUpdate = true;
          } else if (reg.installing) {
            await new Promise<void>((resolve) => {
              const worker = reg.installing!;
              const done = () => {
                worker.removeEventListener('statechange', onState);
                resolve();
              };
              const onState = () => {
                if (worker.state === 'installed' || worker.state === 'redundant') {
                  if (worker.state === 'installed' && navigator.serviceWorker.controller) {
                    foundUpdate = true;
                    setStatus('update-ready');
                  }
                  done();
                }
              };
              worker.addEventListener('statechange', onState);
              window.setTimeout(done, 4500);
            });
          }
        }
      }

      const remote = await fetchRemoteVersion();
      setLastCheckedAt(Date.now());
      if (remote && remote.buildId !== currentBuildId) {
        setAvailableVersion(remote.version);
        // Trigger SW fetch once more in case CDN just updated sw.js
        await regRef.current?.update().catch(() => undefined);
        foundUpdate = true;
        setStatus('update-ready');
      }
    } catch {
      // Ignore transient network errors
    }

    if (!foundUpdate) {
      setStatus(navigator.onLine ? 'up-to-date' : 'offline');
    }
  }, [currentBuildId, fetchRemoteVersion, markWaitingWorker, supported]);

  const applyUpdate = useCallback(() => {
    try {
      onBeforeReloadRef.current?.();
    } catch {
      // Never block update on save error
    }

    setStatus('updating');
    reloadingRef.current = false;

    const doReload = () => {
      if (reloadingRef.current) return;
      reloadingRef.current = true;
      window.location.reload();
    };

    const waiting = regRef.current?.waiting;
    if (waiting) {
      waiting.postMessage({ type: 'SKIP_WAITING' });
      window.setTimeout(doReload, 1500);
    } else if (supported && regRef.current) {
      regRef.current
        .update()
        .then(() => {
          if (regRef.current?.waiting) {
            regRef.current.waiting.postMessage({ type: 'SKIP_WAITING' });
            window.setTimeout(doReload, 1500);
          } else {
            doReload();
          }
        })
        .catch(doReload);
    } else {
      doReload();
    }
  }, [supported]);

  const promptInstall = useCallback(async () => {
    const ev = installEventRef.current;
    if (!ev) return;
    await ev.prompt();
    try {
      await ev.userChoice;
    } finally {
      installEventRef.current = null;
      setCanInstall(false);
    }
  }, []);

  // Online/offline listeners & beforeinstallprompt
  useEffect(() => {
    const onOnline = () => {
      setOnline(true);
      if (supported) checkForUpdate();
    };
    const onOffline = () => {
      setOnline(false);
      setStatus((prev) => (prev === 'update-ready' ? 'update-ready' : 'offline'));
    };
    const onInstallPrompt = (e: Event) => {
      e.preventDefault();
      installEventRef.current = e as BeforeInstallPromptEvent;
      setCanInstall(true);
    };
    const onAppInstalled = () => {
      installEventRef.current = null;
      setCanInstall(false);
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, [checkForUpdate, supported]);

  // Register Service Worker & listen for updates
  useEffect(() => {
    if (!supported) return;

    let cancelled = false;
    let refreshing = false;

    const onControllerChange = () => {
      if (refreshing) return;
      if (reloadingRef.current) return;
      refreshing = true;
      reloadingRef.current = true;
      try {
        onBeforeReloadRef.current?.();
      } catch {
        // Ignore
      }
      window.location.reload();
    };

    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

    navigator.serviceWorker
      .register('./sw.js', { scope: './', updateViaCache: 'none' })
      .then((reg) => {
        if (cancelled) return;
        regRef.current = reg;
        setSwReady(true);

        if (markWaitingWorker(reg)) {
          fetchRemoteVersion().then((remote) => {
            if (remote && !cancelled) setAvailableVersion(remote.version);
          });
        }

        reg.addEventListener('updatefound', () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              setStatus('update-ready');
              fetchRemoteVersion().then((remote) => {
                if (remote && !cancelled) setAvailableVersion(remote.version);
              });
            }
          });
        });

        // Initial background version check
        if (navigator.onLine) {
          checkForUpdate();
        } else {
          setStatus('offline');
        }
      })
      .catch(() => {
        if (!cancelled) setStatus('unsupported');
      });

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        checkForUpdate();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    const interval = window.setInterval(() => {
      if (navigator.onLine) checkForUpdate();
    }, UPDATE_CHECK_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    };
  }, [checkForUpdate, fetchRemoteVersion, markWaitingWorker, supported]);

  return {
    status,
    online,
    currentVersion,
    availableVersion,
    lastCheckedAt,
    canInstall,
    swReady,
    checkForUpdate,
    applyUpdate,
    promptInstall,
  };
}
