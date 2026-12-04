import { afterEach, describe, expect, mock, test } from "bun:test";
import { listPublishedPosts, listProjects } from "../seo/content.ts";
import { collectSitemapUrls, renderSitemap } from "../seo/sitemap.ts";
import { blogPostUrl, projectUrl } from "../seo/meta.ts";

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });
const config = { url: "https://content.example", key: "public-test-key" };
const post = { id: "31d795a9-daf5-45e3-86d7-85b84d64161c", title: "Security & privacy", content: "Article", excerpt: null, featured_image_url: null, created_at: "2025-12-04T12:00:00Z", updated_at: "2026-12-03T12:00:00Z" };
const project = { id: "977cb2a3-ff4d-43e1-8304-8bac9d701663", title: "Community project", description: "Project", thumbnail_url: null, created_at: "2025-12-04T12:00:00Z" };

describe("public sitemap", () => {
  test("includes canonical blog and project links with content-specific dates", () => {
    const urls = collectSitemapUrls({ posts: [post], projects: [project] });
    expect(urls.find((u) => u.loc.endsWith(blogPostUrl(post)))?.lastmod).toBe("2026-12-03");
    expect(urls.find((u) => u.loc.endsWith(projectUrl(project)))?.lastmod).toBe("2025-12-04");
    expect(urls.find((u) => u.loc === "https://cyberdhators.com/")?.lastmod).toBeUndefined();
    expect(renderSitemap(urls)).toContain(`<loc>https://cyberdhators.com${blogPostUrl(post)}</loc>`);
    expect(renderSitemap(urls)).toContain(`<loc>https://cyberdhators.com${projectUrl(project)}</loc>`);
  });
  test("fetches every blog page even when the API caps each response", async () => {
    const requests = [];
    globalThis.fetch = mock(async (url) => {
      requests.push(String(url));
      const offset = new URL(url).searchParams.get("offset");
      return Response.json(offset === "0" ? [post] : offset === "1" ? [{ ...post, id: project.id }] : []);
    });
    expect(await listPublishedPosts(config)).toHaveLength(2);
    expect(requests.every((url) => new URL(url).searchParams.get("published") === "eq.true")).toBe(true);
    expect(requests.at(-1)).toContain("offset=2");
  });
  test("includes all public projects without adding approval filters", async () => {
    const requests = [];
    globalThis.fetch = mock(async (url) => {
      requests.push(String(url));
      return Response.json(new URL(url).searchParams.get("offset") === "0" ? [project] : []);
    });
    expect(await listProjects(config)).toEqual([project]);
    expect(requests.every((url) => !new URL(url).searchParams.has("approved"))).toBe(true);
  });
  test("rejects failed content reads instead of returning an empty sitemap", async () => {
    globalThis.fetch = mock(async () => new Response("Unavailable", { status: 503 }));
    await expect(listPublishedPosts(config)).rejects.toThrow("responded 503");
  });
});