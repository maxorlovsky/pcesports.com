# VRS recaps

The daily job reads finished PandaScore series from the Cologne Major onwards and compares their participants in Valve's global invitation releases. The bare clone lives in the job state directory. The data branch holds the recap archive. A build with no archive has no recap routes or Watch link.

The release and disclosure rules are in section 5 of `docs/feasibility/vrs-recaps.md`. Aliases map a PandaScore name to a Valve name, or to an object with a name and a player nickname to distinguish same-name rows. An unresolved row is omitted. Every published page keeps its numeric series URL if the source is withdrawn.

Watch has no dependency on recaps. The shell composes the latest link with Watch, registers recap paths for generation and the sitemap, and exposes the recap route. Remove those bindings and the data-job and build-check calls when retiring the domain.

To retire recaps, first remove the refresh call and the `job.mjs` write of `RECAP_DATA` from `state.recapArchive`, then let the next data publish omit `recaps.json`. The data pull requires a domain manifest for every file it receives. Once the data branch has dropped the file, remove the shell bindings, checks and domain, then the unused `fetchRecapStages` export and implementation in `matches`.
