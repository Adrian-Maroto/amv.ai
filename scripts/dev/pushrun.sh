#!/bin/bash
# pushrun.sh message-file name - one commit with the tree of HEAD, on top of main (or of what is waiting on the branch),
# and the complete run asked for. One parent, always: main then goes forward to this very commit (tomain.sh), and the
# branch and main are the same afterwards. Merge commits here, and copies on main, once left main "155 behind" with
# nothing missing - and main takes no merge commits.
S=${AMV_SCRATCH:-/tmp/amv-dev}; mkdir -p $S; cd $(git rev-parse --show-toplevel); BR=${AMV_BRANCH:?set AMV_BRANCH to your own working branch}
[ -s "$1" ] && [ -n "$2" ] || { echo "pushrun.sh message-file name"; exit 1; }
[ -z "$(git status --porcelain)" ] || { echo "commit first: what is not committed is not sent"; exit 1; }
git fetch -q origin main; git fetch -q origin $BR 2>/dev/null; M=$(git rev-parse origin/main); B=$(git rev-parse -q --verify origin/$BR || echo $M)
if git merge-base --is-ancestor $B $M; then B=$M
elif ! git merge-base --is-ancestor $M $B; then echo "main has moved on without $BR: bring main's work in and use a new branch name (never a force-push)"; exit 1; fi
git merge-base --is-ancestor $M HEAD || [ "$(git merge-base HEAD $M)" = "$M" ] || { echo "HEAD does not have main's latest work: it would be undone"; exit 1; }
C=$(git commit-tree HEAD^{tree} -p $B -F "$1"); git push -q origin $C:refs/heads/$BR || exit 1
echo "pushed $C"; echo $C > $S/$2.commit
gh api -X POST repos/Adrian-Maroto/amv.ai/actions/workflows/test.yml/dispatches -f ref=$BR && echo "asked for the complete run"
