import snapshot from "../data/github-snapshot.json";
import {
  releaseRepositories,
  summarizeProfile,
  type ApiReleaseEntry,
  type ApiRepository,
  type ApiUser,
  type GithubProfile,
} from "./github-profile";

export { githubProfileRows, type GithubProfile } from "./github-profile";

// ─── Public GitHub data ──────────────────────────────────────────────────────────────────────
// Live data from the public API, cached for the session. When GitHub is unreachable or rate
// limits the visitor, the snapshot taken at build time answers instead.

export interface CommitSummary {
  sha: string;
  date: string;
  author: string;
  message: string;
}

export interface ReleaseSummary {
  tag: string;
  date: string;
  url: string;
  count: number;
  assets: { name: string; url: string; size: number }[];
}

export type RepositoryName = "arcessa-launcher" | "demiArch";

export interface Sourced<Value> {
  value: Value;
  live: boolean;
}

const apiRoot = "https://api.github.com/repos/berition/";
const userRoot = "https://api.github.com/users/berition";

async function cachedJson<Value>(key: string, url: string): Promise<Value> {
  const cacheKey = `github:${key}`;
  const cached = sessionStorage.getItem(cacheKey);
  if (cached) return JSON.parse(cached) as Value;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
    const parsed = (await response.json()) as Value;
    sessionStorage.setItem(cacheKey, JSON.stringify(parsed));
    return parsed;
  } finally {
    clearTimeout(timer);
  }
}

interface ApiCommit {
  sha: string;
  commit: { message: string; author: { name: string; date: string } };
}

interface ApiRelease {
  tag_name: string;
  published_at: string;
  html_url: string;
  assets: { name: string; browser_download_url: string; size: number }[];
}

export async function recentCommits(
  repository: RepositoryName,
): Promise<Sourced<CommitSummary[]>> {
  try {
    const commits = await cachedJson<ApiCommit[]>(
      `commits:${repository}`,
      `${apiRoot}${repository}/commits?per_page=12`,
    );
    return {
      live: true,
      value: commits.map((entry) => ({
        sha: entry.sha.slice(0, 7),
        date: entry.commit.author.date,
        author: entry.commit.author.name,
        message: entry.commit.message.split("\n")[0] ?? "",
      })),
    };
  } catch {
    return { live: false, value: snapshot[repository] };
  }
}

export async function latestRelease(
  repository: RepositoryName,
): Promise<Sourced<ReleaseSummary>> {
  const fallback = snapshot[`${repository}-release`];
  try {
    const release = await cachedJson<ApiRelease>(
      `release:${repository}`,
      `${apiRoot}${repository}/releases/latest`,
    );
    return {
      live: true,
      value: {
        tag: release.tag_name,
        date: release.published_at,
        url: release.html_url,
        count: fallback.count,
        assets: release.assets.map((asset) => ({
          name: asset.name,
          url: asset.browser_download_url,
          size: asset.size,
        })),
      },
    };
  } catch {
    return { live: false, value: fallback };
  }
}

/**
 * Profile and repository totals for github-fetch: live from the public API, or the snapshot
 * taken on profile.date when GitHub is unreachable or rate limits the visitor.
 */
export async function githubProfile(): Promise<Sourced<GithubProfile>> {
  try {
    const [user, repositories, ...releaseLists] = await Promise.all([
      cachedJson<ApiUser>("profile:user", userRoot),
      cachedJson<ApiRepository[]>(
        "profile:repos",
        `${userRoot}/repos?per_page=100&type=owner`,
      ),
      ...releaseRepositories.map((repository) =>
        cachedJson<ApiReleaseEntry[]>(
          `profile:releases:${repository}`,
          `${apiRoot}${repository}/releases?per_page=100`,
        ),
      ),
    ]);
    const releases = Object.fromEntries(
      releaseRepositories.map((repository, index) => [repository, releaseLists[index] ?? []]),
    ) as Record<RepositoryName, ApiReleaseEntry[]>;
    const today = new Date().toISOString().slice(0, 10);
    return { live: true, value: summarizeProfile(user, repositories, releases, today) };
  } catch {
    return { live: false, value: snapshot.profile as GithubProfile };
  }
}

export const snapshotDate = snapshot.snapshotDate;

export function shortDate(isoDate: string): string {
  return new Date(isoDate).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function relativeTime(isoDate: string): string {
  const seconds = (Date.now() - new Date(isoDate).getTime()) / 1000;
  const units: [string, number][] = [
    ["year", 31_536_000],
    ["month", 2_592_000],
    ["week", 604_800],
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
  ];
  for (const [name, size] of units) {
    if (seconds >= size) {
      const amount = Math.floor(seconds / size);
      return `${amount} ${name}${amount === 1 ? "" : "s"} ago`;
    }
  }
  return "just now";
}

/** Fills [data-release] lines in content with the latest release, live or from snapshot. */
export function hydrateReleaseLines(container: ParentNode): void {
  for (const line of container.querySelectorAll<HTMLElement>("[data-release]")) {
    const repository = line.dataset.release as RepositoryName;
    void latestRelease(repository).then(({ value, live }) => {
      line.replaceChildren(
        "Latest release: ",
        Object.assign(document.createElement("a"), { href: value.url, textContent: value.tag }),
        ` · ${shortDate(value.date)} · ${value.count} releases`,
        live ? "" : " (cached)",
      );
    });
  }
}
