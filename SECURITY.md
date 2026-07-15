# Security

## Project status

This repository is a prototype meeting app, not a production-hardened service.
Do not use it for sensitive or regulated content without performing your own
security review.

## Dependency note

Microsoft Live Share 1.4.x requires Fluid Framework 1.x. That legacy dependency
tree has transitive npm advisories for which no compatible upstream release is
currently available. The repository overrides the critical `jsrsasign`
advisory to a patched version, but lower-severity legacy advisories remain.

## Reporting

Please report project-specific security issues privately through GitHub's
security advisory feature:

https://github.com/vineeththomasalex/teams-whiteboard-app/security/advisories/new
