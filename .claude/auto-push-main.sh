#!/usr/bin/env bash
# Auto-sync committed work. Safety net so no finished change is left only on the
# feature branch. Runs on Stop.
# Deliberately conservative: does NOTHING unless the tree is clean, we're on the
# designated feature branch, and there are new commits past origin/main.
#
# MAIN MOVES ONLY ON A COMMIT THE GATE HAS PASSED.
#
# Render deploys main, so fast-forwarding it on every commit deployed whatever
# had just been committed - including a commit that was red for the few minutes
# before the follow-up fixed it. That is where a mailbox full of CI failure mail
# came from: not one broken thing, but unproven commits reaching main.
# `npm run check` writes .gate-pass with the SHA it passed on. The branch is
# still pushed unconditionally, so work is never stranded; main waits.
set -uo pipefail
ROOT="$(git rev-parse --show-toplevel 2>/dev/null)" || exit 0
cd "$ROOT" || exit 0

# ANY SESSION'S BRANCH, EITHER ACCOUNT (owner, Dec 9: "both accounts just
# work, then automatically send it to main"). This was hard-wired to one branch
# name, so another account's session - which the platform gives a branch of
# its own - never reached main. Any claude/* branch may now move main, on the
# same two conditions as before: the gate passed on this exact tree, and main
# only moves FORWARD. If the other account moved main first, this one waits
# and says so; nothing is ever overwritten.

# 1. Never push a work-in-progress tree.
[ -z "$(git status --porcelain)" ] || exit 0
# 2. Only a session's own work branch.
branch="$(git rev-parse --abbrev-ref HEAD 2>/dev/null)"
case "$branch" in claude/*) ;; *) exit 0 ;; esac
# 3. Only act when there is something main does not have, as main is NOW.
git fetch --quiet origin main 2>/dev/null || true
head="$(git rev-parse HEAD 2>/dev/null)"
base="$(git rev-parse origin/main 2>/dev/null || echo none)"
if [ "$head" = "$base" ]; then
  # Everything is on main - which is not the same as live. Said at most once
  # every six hours, and only while main's tests are red (LESSONS 707).
  said="$ROOT/.git/amv-live-said"
  if [ ! -f "$said" ] || [ -n "$(find "$said" -mmin +360 2>/dev/null)" ]; then
    line="$(timeout 40 node scripts/live-behind.mjs 2>/dev/null | tr -d '"\\' | head -1)"
    case "$line" in *FAILED*) touch "$said" 2>/dev/null; printf '{"systemMessage":"%s"}\n' "$line" ;; esac
  fi
  exit 0
fi

# The branch always goes up: unproven is not the same as unwanted, and work that
# only exists on one machine is the thing this hook was written to prevent.
# A refusal here (the remote branch is ahead) is reported, and does not stop
# proven work from reaching main below.
if ! git push origin "$branch:$branch" --quiet 2>&1; then
  printf '{"systemMessage":"Push of %s to its branch was refused (the remote branch is ahead) - main is still synced below if the gate passed"}\n' "$branch"
fi

# Has the full gate passed on exactly these FILES?
#
# This compared the marker to HEAD, and check.mjs wrote HEAD into it - both
# reasonable, and together they made main unmovable under the ordinary way of
# working. The gate records the commit that exists WHILE it runs, which is the
# one BEFORE the changes it is testing; committing then moves HEAD past it and
# the marker can never catch up. main sat still for a day and a half with six
# proven commits behind it, CI never saw them because it only runs on main, and
# the deploy that follows CI was skipped every time. Nothing was broken and
# nothing said anything.
#
# The gate proves a TREE, so it records a tree, and this asks HEAD for its own.
# Step 1 above already refused a dirty tree, so at this point HEAD's tree IS the
# working tree - which makes the comparison exact rather than close enough, and
# correct whether somebody gates before committing or after.
gate=""
[ -f .gate-pass ] && gate="$(tr -d '[:space:]' < .gate-pass)"
tree="$(git rev-parse 'HEAD^{tree}' 2>/dev/null || echo none)"
if [ "$gate" != "$tree" ]; then
  printf '{"systemMessage":"Pushed %s to its branch. main NOT moved: npm run check has not passed on %s, and Render deploys main. Run the gate, then it syncs."}\n' \
    "$branch" "$(git rev-parse --short HEAD)"
  exit 0
fi

# Proven. Fast-forward main to it - never a force. If main has work this
# branch does not (the other account got there first), it waits.
if ! git merge-base --is-ancestor origin/main HEAD 2>/dev/null; then
  printf '{"systemMessage":"main has work this branch does not (another session pushed first). Merge origin/main into %s, run the gate, and it syncs."}\n' "$branch"
  exit 0
fi
if git push origin "HEAD:main" --quiet 2>&1; then
  printf '{"systemMessage":"Auto-synced %s to main (%s, gate passed)"}\n' "$branch" "$(git rev-parse --short HEAD)"
else
  printf '{"systemMessage":"Branch pushed, but main did NOT move — push manually"}\n'
fi
exit 0
