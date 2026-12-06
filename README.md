# Biofuel Watch

Global biofuel and bioenergy policy tracker with CIVanta carbon-intensity calculators.

**Live app**: https://www.globalbioenergywatch.org

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Architecture and database

This is an unmanaged multi-package repository: the root contains the TanStack
Start application and `remotion/` is a separate video package, without a root
workspace configuration. See [Backend database reference](docs/backend-tables.md)
for the Supabase tables, relationships, access policies, functions, and
scheduled jobs.

The incremental feature-organization rules and target source layout are in the
[application architecture guide](docs/architecture.md).

## Deployment

Production deployments are built from `main` with Vercel.
