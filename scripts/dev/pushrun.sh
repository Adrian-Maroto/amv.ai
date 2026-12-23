#!/bin/bash
S=${AMV_SCRATCH:-/tmp/amv-dev}; mkdir -p $S; cd $(git rev-parse --show-toplevel); BR=${AMV_BRANCH:?set AMV_BRANCH to your own working branch}
git rev-parse HEAD^{tree} > $S/$2.tree; git fetch -q origin main; git fetch -q origin $BR 2>/dev/null; B=$(git rev-parse -q --verify origin/$BR || git rev-parse origin/main)
C=$(git commit-tree HEAD^{tree} -p $B -p HEAD -m "$1"); git push -q origin $C:refs/heads/$BR && echo "pushed $C"; echo $C > $S/$2.commit
gh api -X POST repos/Adrian-Maroto/amv.ai/actions/workflows/test.yml/dispatches -f ref=$BR && echo "asked for the complete run"
