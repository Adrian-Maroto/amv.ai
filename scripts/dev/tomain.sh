#!/bin/bash
# tomain.sh name - main goes forward to exactly the commit whose complete run is green. Never a copy, never by force.
S=${AMV_SCRATCH:-/tmp/amv-dev}; R=repos/Adrian-Maroto/amv.ai; cd $(git rev-parse --show-toplevel); C=$(cat $S/$1.commit) || exit 1
OK=$(gh api "$R/actions/runs?head_sha=$C&per_page=50" --jq '[.workflow_runs[]|select(.name=="tests" and .conclusion=="success")]|length'); [ "${OK:-0}" -gt 0 ] 2>/dev/null || { echo "no green complete run on $C"; exit 1; }
git fetch -q origin main; git merge-base --is-ancestor origin/main $C || { echo "main has moved on: $C is not on top of it"; exit 1; }
git push origin $C:refs/heads/main 2>&1 | tail -1; git fetch -q origin main; echo "main is $(git log -1 --format='%h %s' origin/main)"
