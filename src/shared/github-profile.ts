// ─── GitHub profile summary ──────────────────────────────────────────────────────────────────
// Pure helpers that turn public GitHub API answers (or the build-time snapshot) into the
// numbers github-fetch shows. Only public, owned repositories count, so nothing private can
// leak into the card.

export interface ProfileRelease {
  repository: RepositoryName;
  tag: string;
  count: number;
}

export interface GithubProfile {
  handle: string;
  publicRepos: number;
  stars: number;
  languages: string[];
  releases: ProfileRelease[];
  /** Day the numbers were read, YYYY-MM-DD. */
  date: string;
}

export type RepositoryName = "arcessa-launcher" | "demiArch";

export interface ApiUser {
  login: string;
  public_repos: number;
}

export interface ApiRepository {
  name: string;
  private: boolean;
  fork: boolean;
  stargazers_count: number;
  language: string | null;
}

export interface ApiReleaseEntry {
  tag_name: string;
  draft: boolean;
}

/** Repositories whose release counts the profile card lists. */
export const releaseRepositories: RepositoryName[] = ["arcessa-launcher", "demiArch"];

export const profileFocus = "Linux systems, Android apps, and custom tools";

const releaseLabels: Record<RepositoryName, string> = {
  "arcessa-launcher": "Arcessa Launcher",
  demiArch: "demiArch",
};

/** Public repositories owned by the account (forks included, private ones never). */
export function ownedPublicRepositories(repositories: ApiRepository[]): ApiRepository[] {
  return repositories.filter((repository) => !repository.private);
}

/** Primary languages of the public repositories, most repositories first, then A to Z. */
export function primaryLanguages(repositories: ApiRepository[]): string[] {
  const counts = new Map<string, number>();
  for (const repository of ownedPublicRepositories(repositories)) {
    if (!repository.language) continue;
    counts.set(repository.language, (counts.get(repository.language) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort(([nameA, countA], [nameB, countB]) => countB - countA || nameA.localeCompare(nameB))
    .map(([name]) => name);
}

export function summarizeProfile(
  user: ApiUser,
  repositories: ApiRepository[],
  releases: Record<RepositoryName, ApiReleaseEntry[]>,
  date: string,
): GithubProfile {
  const owned = ownedPublicRepositories(repositories);
  return {
    handle: user.login,
    publicRepos: user.public_repos,
    stars: owned.reduce((total, repository) => total + repository.stargazers_count, 0),
    languages: primaryLanguages(repositories),
    releases: releaseRepositories.map((repository) => {
      const published = releases[repository].filter((release) => !release.draft);
      return {
        repository,
        tag: published[0]?.tag_name ?? "",
        count: published.length,
      };
    }),
    date,
  };
}

function publicRepositories(count: number): string {
  return `${count} public ${count === 1 ? "repository" : "repositories"}`;
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

/** The github-fetch rows, in card order. */
export function githubProfileRows(
  profile: GithubProfile,
  live: boolean,
): [string, string][] {
  const releases = profile.releases
    .map((release) => {
      const label = releaseLabels[release.repository];
      if (!release.tag) return `${label}: ${plural(release.count, "release")}`;
      return `${label} ${release.tag} (${plural(release.count, "release")})`;
    })
    .join(", ");
  const rows: [string, string][] = [
    ["Handle", `${profile.handle} (github.com/${profile.handle})`],
    ["Focus", profileFocus],
    ["Repos", publicRepositories(profile.publicRepos)],
    ["Stars", String(profile.stars)],
  ];
  if (profile.languages.length > 0) rows.push(["Languages", profile.languages.join(", ")]);
  if (releases) rows.push(["Releases", releases]);
  rows.push(["Data", live ? "live from the GitHub API" : `snapshot from ${profile.date}`]);
  return rows;
}
