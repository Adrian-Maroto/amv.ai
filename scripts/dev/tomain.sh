#!/bin/bash
S=${AMV_SCRATCH:-/tmp/amv-dev}; cd $(git rev-parse --show-toplevel); T=$(cat $S/$1.tree); git fetch -q origin main
[ "$(git rev-parse $(cat $S/$1.commit)^{tree})" = "$T" ] || { echo "not the checked tree"; exit 1; }
C=$(git commit-tree $T -p $(git rev-parse origin/main) -F $2); git push origin $C:refs/heads/main 2>&1 | tail -1; echo $C > $S/main.commit; echo $C
