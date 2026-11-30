// Prerendered by `nuxt generate` (nuxt.config.ts) into a static sitemap.xml: nothing runs on the server.
import { loadRecaps, recapPath } from '~~/app/domains/recaps';
import { guidePaths } from '~~/app/domains/guides';
import { SITEMAP_PATHS, sitemapXml } from '~~/app/domains/site';

export default defineEventHandler((event) => {
  setResponseHeader(event, 'content-type', 'application/xml; charset=utf-8');

  const paths = loadRecaps().map((r) => recapPath(r.event.id));
  return sitemapXml([...SITEMAP_PATHS, ...guidePaths(), ...paths]);
});
