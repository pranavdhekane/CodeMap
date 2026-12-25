export const GITHUB_REPO = "pranavdhekane/CodeMap"
export const REPO_URL = `https://github.com/${GITHUB_REPO}`
export const RELEASES_URL = `${REPO_URL}/releases`

export interface AppRelease {
  tag: string
  name: string
  publishedAt: string | null
  body: string
  htmlUrl: string
  prerelease: boolean
  exeUrl: string | null
  exeName: string | null
  exeSize: number | null
  cliUrl: string | null
  cliSize: number | null
}

interface GitHubAsset {
  name: string
  size: number
  browser_download_url: string
}

interface GitHubRelease {
  tag_name: string
  name: string | null
  body: string | null
  html_url: string
  draft: boolean
  prerelease: boolean
  published_at: string | null
  assets: GitHubAsset[]
}

/** Fetch published CodeMap releases with their Windows app (.exe) and CLI (.zip) from GitHub. */
export async function fetchReleases(): Promise<AppRelease[]> {
  const res = await fetch(
    `https://api.github.com/repos/${GITHUB_REPO}/releases?per_page=15`,
    { headers: { Accept: "application/vnd.github+json" } }
  )
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`)
  }
  const data = (await res.json()) as GitHubRelease[]
  return data
    .filter((release) => !release.draft)
    .map((release) => {
      const exe = release.assets.find((asset) =>
        asset.name.toLowerCase().endsWith(".exe")
      )
      const cli = release.assets.find((asset) =>
        asset.name.startsWith("codemap-cli")
      )
      return {
        tag: release.tag_name,
        name: release.name?.trim() || release.tag_name,
        publishedAt: release.published_at,
        body: release.body?.trim() || "",
        htmlUrl: release.html_url,
        prerelease: release.prerelease,
        exeUrl: exe?.browser_download_url ?? null,
        exeName: exe?.name ?? null,
        exeSize: exe?.size ?? null,
        cliUrl: cli?.browser_download_url ?? null,
        cliSize: cli?.size ?? null,
      }
    })
}
