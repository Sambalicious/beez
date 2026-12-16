import { BrowserWindow, session, type WebContents } from 'electron';
import type { CoursePageFetcher, FetchedCoursePage } from '../../api/src/course-fetch.ts';

const BROWSER_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';

const READY_STATE_SCRIPT = `(() => {
  const scripts = Array.from(document.scripts || []);
  const hasCourseLd = scripts.some((script) => {
    const type = (script.type || '').toLowerCase();
    return type === 'application/ld+json' && /"@type"\\s*:\\s*"Course"/.test(script.textContent || '');
  });
  if (!hasCourseLd) return null;
  return {
    html: document.documentElement ? document.documentElement.outerHTML : '',
    url: location.href,
  };
})()`;

const fetchingContents = new Set<number>();

export function isCourseFetchContents(contents: WebContents): boolean {
  return fetchingContents.has(contents.id);
}

function isUdemyHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return host === 'www.udemy.com' || host === 'udemy.com';
}

export const fetchCoursePageInWindow: CoursePageFetcher = (url: string) =>
  new Promise<FetchedCoursePage>((resolve, reject) => {
    let settled = false;
    let pollTimer: NodeJS.Timeout | null = null;
    let deadlineTimer: NodeJS.Timeout | null = null;

    // Use a fresh in-memory session for each fetch so a stale challenge cookie never blocks the next course.
    const partition = `beez-udemy-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const fetchSession = session.fromPartition(partition);
    fetchSession.setPermissionRequestHandler((_contents, _permission, callback) => {
      callback(false);
    });
    fetchSession.setPermissionCheckHandler(() => false);
    const win = new BrowserWindow({
      show: false,
      width: 1280,
      height: 900,
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        webSecurity: true,
        backgroundThrottling: false,
        partition,
      },
    });
    const contentsId = win.webContents.id;
    fetchingContents.add(contentsId);
    win.webContents.setUserAgent(BROWSER_UA);
    win.webContents.setAudioMuted(true);
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (event, target) => {
      try {
        if (!isUdemyHost(new URL(target).hostname)) event.preventDefault();
      } catch {
        event.preventDefault();
      }
    });

    const cleanup = () => {
      if (pollTimer) clearTimeout(pollTimer);
      if (deadlineTimer) clearTimeout(deadlineTimer);
      fetchingContents.delete(contentsId);
      if (!win.isDestroyed()) win.destroy();
    };
    const finish = (error: Error | null, page?: FetchedCoursePage) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (error) reject(error);
      else resolve(page!);
    };

    const poll = async () => {
      if (settled) return;
      if (win.isDestroyed()) {
        finish(new Error('Udemy page window closed.'));
        return;
      }
      try {
        const info = (await win.webContents.executeJavaScript(READY_STATE_SCRIPT, true)) as
          | { html?: unknown; url?: unknown }
          | null;
        if (info && typeof info.html === 'string' && info.html.length > 0) {
          if (info.html.length > 6 * 1024 * 1024) {
            finish(new Error('Udemy course page was too large.'));
            return;
          }
          finish(null, {
            html: info.html,
            finalUrl: typeof info.url === 'string' && info.url ? info.url : url,
          });
          return;
        }
      } catch {
        // The hidden page is still navigating or solving a challenge.
      }
      if (!settled) {
        pollTimer = setTimeout(() => {
          void poll();
        }, 500);
      }
    };

    deadlineTimer = setTimeout(() => {
      finish(new Error('Udemy did not return a public course page in time.'));
    }, 35000);
    win.loadURL(url).catch(() => {
      // Redirects and challenge pages can reject the first load; polling keeps checking.
    });
    pollTimer = setTimeout(() => {
      void poll();
    }, 800);
  });
