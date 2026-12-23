#!/bin/bash
S=${AMV_SCRATCH:-/tmp/amv-dev}; ROOT=${TREE:-$(git rev-parse --show-toplevel)}; mkdir -p $S/wl; J=$1; shift; export S; cd $ROOT
one(){ timeout 100 node $1 > $S/wl/$(basename $1).txt 2>&1; r=$?; t=$(sed 's/\x1b\[[0-9;]*m//g' $S/wl/$(basename $1).txt); [ $r = 0 ] && echo ok || { echo "FAIL $(basename $1 .test.mjs)"; echo "$t" | grep -a -A2 '✗\|Error' | head -8 | cut -c1-420; }; }; export -f one
printf '%s\n' "$@" | xargs -P$J -I{} bash -c 'one {}' | sort | uniq -c | sort -rn | head -60
