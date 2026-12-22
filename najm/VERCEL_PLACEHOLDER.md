# Placeholder for the Vercel project "najm"

The Vercel project `najm` is linked to this whole repository with Root Directory `najm`.
The real Najm app lives only on branch `claude/project-thread-fgtbv0`.

Without this folder, every push from any other branch (client sites, Qadada, merges into
`claude/project-thread-plh9mw`) failed on Vercel with
"The specified Root Directory "najm" does not exist", before the project's Ignored Build Step
could run. With this folder present, the Ignored Build Step runs and cancels those builds,
so only the Najm branch builds on Vercel.

Do not delete. Client sites are deployed by the cPanel cron (only `dist/` is copied), not by Vercel.
