#!/bin/bash
for f in e2e/*.spec.ts; do
  echo "npm run test:e2e:file -- $f"
done
