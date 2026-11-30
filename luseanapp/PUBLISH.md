# Cursor Apps publish root

This folder is a **publish-only copy** of the LuseanApp Next.js tree so Cursor can bind a separate app slug (`luseanapp`) from the repo root app (`sfraga-advocacia`).

Source of truth remains the repository root. Before republishing this slug, refresh from root (exclude `node_modules`, `.next`, `.git`):

```bash
# from repo root
rm -rf luseanapp
mkdir luseanapp
cp -a ./. ./luseanapp/  # then remove luseanapp/.git luseanapp/node_modules luseanapp/.next luseanapp/luseanapp if nested
```

Prefer a small sync script in `scripts/` when this is used regularly.
