#!/bin/bash
S=${AMV_SCRATCH:-/tmp/amv-dev}; ROOT=${TREE:-$(git rev-parse --show-toplevel)}; mkdir -p $S/el; J=$1; shift; export S ROOT; cd $ROOT
one(){ timeout 175 node $ROOT/tests/e2e/$1.test.mjs > $S/el/$1.txt 2>&1; r=$?; t=$(sed 's/\x1b\[[0-9;]*m//g' $S/el/$1.txt); echo "$([ $r = 0 ] && echo ok || echo FAIL) $1 $(echo "$t" | grep -a ' passed' | tail -1)"; [ $r = 0 ] || echo "$t" | grep -a -A2 '✗\|Error' | head -${LINES_MAX:-9} | cut -c1-${W:-420}; }; export -f one
printf '%s\n' "$@" | xargs -P$J -I{} bash -c 'one {}'
