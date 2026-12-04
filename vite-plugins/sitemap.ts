import { loadEnv, type Plugin } from "vite";
import { listProjects, listPublishedPosts } from "../src/seo/content";
import { collectSitemapUrls, renderSitemap, type SitemapContent } from "../src/seo/sitemap";

/**
 * - Writes a static sitemap.xml into the client build. The Cloudflare Worker serves a live
 *   version instead; this file is the fallback for hosts that only serve static files.
 */
export function sitemap(): Plugin {
  let root = process.cwd();
  let env: Record<string, string> = {};

  async function generate(): Promise<string> {
    const config = { url: env.VITE_SUPABASE_URL, key: env.VITE_SUPABASE_PUBLISHABLE_KEY };
    if (!config.url || !config.key) throw new Error("Sitemap requires public content connection settings.");
    const [posts, projects] = await Promise.all([listPublishedPosts(config), listProjects(config)]);
    const content: SitemapContent = { posts, projects };
    return renderSitemap(collectSitemapUrls(content));
  }

  return {
    name: "cyber-dhators-sitemap",
    config(config) {
      root = config.root ?? process.cwd();
    },
    configResolved(config) {
      env = loadEnv(config.mode, config.envDir || root, "VITE_");
    },
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        if (request.url?.split("?")[0] !== "/sitemap.xml") return next();
        try {
          const xml = await generate();
          response.setHeader("Content-Type", "application/xml; charset=utf-8");
          response.end(xml);
        } catch {
          response.statusCode = 503;
          response.end("Sitemap temporarily unavailable");
        }
      });
    },
    async generateBundle() {
      if (this.environment && this.environment.name !== "client") return;

      // Never publish a successful but incomplete sitemap after a failed content read.
      this.emitFile({ type: "asset", fileName: "sitemap.xml", source: await generate() });
    },
  };
}
