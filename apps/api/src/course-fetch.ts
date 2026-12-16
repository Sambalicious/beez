export interface FetchedCoursePage {
  html: string;
  finalUrl: string;
}

export type CoursePageFetcher = (url: string) => Promise<FetchedCoursePage>;

const BROWSER_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';

export async function fetchCoursePageWithNode(url: string): Promise<FetchedCoursePage> {
  const response = await fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(20000),
    headers: {
      'user-agent': BROWSER_UA,
      accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'accept-language': 'en-US,en;q=0.9',
    },
  });
  const html = await response.text();
  if (!response.ok) {
    throw new Error(`Udemy returned HTTP ${response.status}.`);
  }
  return { html, finalUrl: response.url || url };
}
