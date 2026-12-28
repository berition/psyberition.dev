// Unit tests for the github-fetch profile rows. Node cannot load the extensionless imports
// or JSON modules the sources use, so bundle first:
//   npx esbuild tools/github-fetch.test.mjs --bundle --platform=node --format=esm \
//     --outfile=/tmp/github-fetch.test.mjs && node --test /tmp/github-fetch.test.mjs
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import {
  githubProfileRows,
  ownedPublicRepositories,
  primaryLanguages,
  summarizeProfile,
} from "../src/shared/github-profile.ts";
import { githubProfile } from "../src/shared/github.ts";

import snapshot from "../src/data/github-snapshot.json";

const repositories = [
  {
    name: "arcessa-launcher",
    private: false,
    fork: false,
    stargazers_count: 1,
    language: "Kotlin",
  },
  { name: "berition", private: false, fork: false, stargazers_count: 1, language: null },
  { name: "demiArch", private: false, fork: false, stargazers_count: 1, language: "Shell" },
  {
    name: "psyberition.dev",
    private: false,
    fork: false,
    stargazers_count: 0,
    language: "TypeScript",
  },
  { name: "hidden", private: true, fork: false, stargazers_count: 40, language: "Rust" },
];

test("private repositories never count toward stars or languages", () => {
  assert.deepEqual(
    ownedPublicRepositories(repositories).map((repository) => repository.name),
    ["arcessa-launcher", "berition", "demiArch", "psyberition.dev"],
  );
  assert.deepEqual(primaryLanguages(repositories), ["Kotlin", "Shell", "TypeScript"]);
});

test("summarizeProfile totals public stars and published releases", () => {
  const profile = summarizeProfile(
    { login: "berition", public_repos: 5 },
    repositories,
    {
      "arcessa-launcher": [
        { tag_name: "v1.6.0", draft: false },
        { tag_name: "v1.5.0", draft: false },
      ],
      demiArch: [
        { tag_name: "v0.2.0", draft: true },
        { tag_name: "v0.1.26", draft: false },
      ],
    },
    "2026-12-28",
  );
  assert.equal(profile.handle, "berition");
  assert.equal(profile.publicRepos, 5);
  assert.equal(profile.stars, 3);
  assert.deepEqual(profile.releases, [
    { repository: "arcessa-launcher", tag: "v1.6.0", count: 2 },
    { repository: "demiArch", tag: "v0.1.26", count: 1 },
  ]);
});

test("github-fetch rows show GitHub profile and repository info", () => {
  const rows = githubProfileRows(snapshot.profile, false);
  assert.deepEqual(rows, [
    ["Handle", "berition (github.com/berition)"],
    ["Focus", "Linux systems, Android apps, and custom tools"],
    ["Repos", "5 public repositories"],
    ["Stars", "3"],
    ["Languages", "Kotlin, Python, Shell, TypeScript"],
    ["Releases", "Arcessa Launcher v1.6.0 (22 releases), demiArch v0.1.26 (28 releases)"],
    ["Data", "snapshot from 2026-12-28"],
  ]);
  const keys = rows.map(([key]) => key);
  for (const systemKey of ["OS", "WM", "Terminal", "Shell", "Editor", "Keyboard"]) {
    assert.ok(!keys.includes(systemKey), systemKey + " is not GitHub info");
  }
});

test("live rows say the data came from the GitHub API", () => {
  const rows = githubProfileRows(snapshot.profile, true);
  assert.deepEqual(rows.at(-1), ["Data", "live from the GitHub API"]);
});

const storage = new Map();
const originalFetch = globalThis.fetch;

beforeEach(() => {
  storage.clear();
  globalThis.sessionStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, String(value)),
  };
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function jsonResponse(body, ok = true) {
  return { ok, status: ok ? 200 : 403, json: async () => body };
}

test("githubProfile uses live public API answers", async () => {
  const answers = {
    "https://api.github.com/users/berition": { login: "berition", public_repos: 5 },
    "https://api.github.com/users/berition/repos?per_page=100&type=owner": repositories,
    "https://api.github.com/repos/berition/arcessa-launcher/releases?per_page=100": [
      { tag_name: "v1.6.0", draft: false },
    ],
    "https://api.github.com/repos/berition/demiArch/releases?per_page=100": [
      { tag_name: "v0.1.26", draft: false },
      { tag_name: "v0.1.25", draft: false },
    ],
  };
  globalThis.fetch = async (url) => {
    assert.ok(url in answers, "unexpected request " + url);
    return jsonResponse(answers[url]);
  };
  const { value, live } = await githubProfile();
  assert.equal(live, true);
  assert.equal(value.stars, 3);
  assert.equal(value.publicRepos, 5);
  assert.deepEqual(value.languages, ["Kotlin", "Shell", "TypeScript"]);
  assert.deepEqual(value.releases, [
    { repository: "arcessa-launcher", tag: "v1.6.0", count: 1 },
    { repository: "demiArch", tag: "v0.1.26", count: 2 },
  ]);
});

test("githubProfile falls back to the snapshot when GitHub refuses", async () => {
  globalThis.fetch = async () => jsonResponse({ message: "rate limited" }, false);
  const { value, live } = await githubProfile();
  assert.equal(live, false);
  assert.deepEqual(value, snapshot.profile);
});

test("githubProfile falls back to the snapshot when the network fails", async () => {
  globalThis.fetch = async () => {
    throw new Error("offline");
  };
  const { value, live } = await githubProfile();
  assert.equal(live, false);
  assert.deepEqual(value, snapshot.profile);
});
