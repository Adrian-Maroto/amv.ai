#!/bin/bash
S=${AMV_SCRATCH:-/tmp/amv-dev}; R=repos/Adrian-Maroto/amv.ai; X=$1; mkdir -p $S/log
if [ ${#X} -ge 40 ]; then for i in $(seq 1 20); do ID=$(timeout 40 gh api "$R/actions/runs?head_sha=$X&per_page=20" --jq '[.workflow_runs[]|select(.name=="tests")][0].id' 2>/dev/null); [ -n "$ID" ] && [ "$ID" != null ] && break; sleep 15; done; else ID=$X; fi
echo "run $ID"
for i in $(seq 1 80); do st=$(timeout 40 gh api "$R/actions/runs/$ID" --jq '.status+" "+(.conclusion//"")' 2>/dev/null); case "$st" in completed*) break;; esac; sleep 25; done
echo "$st"
timeout 60 gh api "$R/actions/runs/$ID/jobs?per_page=30" --jq '.jobs[]|select(.conclusion!="success")|[.id,.name,.conclusion]|@tsv' | tee $S/log/watch-$ID.txt
mkdir -p $S/log/r$ID; while IFS=$'\t' read -r j n c; do [ "$c" = failure ] || continue; timeout 60 gh api "$R/actions/jobs/$j/logs" 2>/dev/null | sed 's/^[0-9TZ:.-]* //; s/\x1b\[[0-9;]*m//g' > "$S/log/r$ID/$n.txt"; done < $S/log/watch-$ID.txt
python3 $(dirname $0)/fails.py $S/log/r$ID 300
