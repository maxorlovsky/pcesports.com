# VRS recaps

The daily job reads tracked PandaScore series from the Cologne Major onwards and compares their participants in Valve's global invitation releases. The bare clone lives in the job state directory. The data branch holds the recap archive. Watch links the newest comparison with rows. Archived events keep their routes when figures are withdrawn. Watch lists open events and recent availability notices without creating new routes. Notices expire after 70 days from the event end or last known activity. Finished events with an ineligible final stage get no notice.

The release and disclosure rules are in section 5 of `docs/feasibility/vrs-recaps.md`. Aliases map a PandaScore name to a Valve name, or to an object with a name and a player nickname to distinguish same-name rows. An unresolved later roster is omitted and explained without naming the team. A confirmed later row without a unique predecessor shows its later figures only.

Watch has no dependency on recaps. The shell composes the latest link with Watch, registers recap paths for generation and the sitemap, and exposes the recap route. Remove those bindings and the data-job and build-check calls when retiring the domain.

To retire recaps, first remove the refresh call and the `job.mjs` write of `RECAP_DATA` from `state.recapArchive` and `state.recapNotices`, then let the next data publish omit `recaps.json`. The data pull requires a domain manifest for every file it receives. Once the data branch has dropped the file, remove the shell bindings, checks and domain, then the unused `fetchRecapStages` export and implementation in `matches`.

Static archives need two separate checks: the sitemap lists every published URL, and the build contains an HTML file for each one. Only the newest recap is reachable by crawling Watch links. The latest-link view registers the archive with Nuxt's `prerenderRoutes` in its setup context during generation. A check with at least two archived events exercises both the linked page and an older one.
