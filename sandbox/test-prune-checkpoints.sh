#!/bin/bash
# Tests prune-checkpoints.sh with a stand-in for GitHub: nothing real is read or deleted.
# Runs with /bin/bash, which on a Mac is version 3.2. Needs jq.
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir "$work/bin"
cat > "$work/bin/gh" <<'G'
#!/bin/bash
[ -z "${DOWN:-}" ] || exit 1
case "$*" in
  *releases\?per_page*) cat "$T/releases.json" ;;
  *releases/assets/*) for a; do :; done; cat "$T/manifest-${a##*/}.json" ;;
  "release delete "*" --cleanup-tag --yes") [ -z "${REFUSE:-}" ] || exit 1; echo "$3" >> "$T/deleted" ;;
  *) echo "unexpected gh call: $*" >&2; exit 1 ;;
esac
G
chmod +x "$work/bin/gh"
day() { if [ "$1" -lt 0 ]; then date -v+$((-$1))d +%F 2>/dev/null || date -d "$((-$1)) days" +%F
        else date -v-"$1"d +%F 2>/dev/null || date -d "$1 days ago" +%F; fi; }
fails=0
# t <name> <ages expected to be deleted, or none> <age>...   age: days ago, with ! wrong checksum, ~ no SHA256SUMS,
# ^ still uploading, m no manifest. LISTED=0: the first time on this computer.
t() {
  local name=$1 want=$2 id=0 rel='[{"tag_name":"living-world-2026-12-18","assets":[]},{"tag_name":"checkpoint-old","assets":[]}]' x n d good bad
  shift 2
  T=$work/case; rm -rf "$T"; mkdir -p "$T/.ember3d"; export T
  [ "${LISTED:-1}" = 0 ] || touch "$T/.ember3d/prune-listed"
  good=$(printf 'a%.0s' {1..64}); bad=$(printf 'b%.0s' {1..64})
  for x in "$@"; do
    id=$((id + 1)); n=${x%[~^m!]}; d=$(day "$n")
    echo "{\"assets\":[{\"asset\":\"restore-a.zip\",\"sha256\":\"$good\"}]}" > "$T/manifest-$id.json"
    rel=$(jq -c --arg t "checkpoint-$d" --arg k "${x#"$n"}" --argjson id $id --arg g "sha256:$good" --arg b "sha256:$bad" '. + [{tag_name: $t, assets: (
      [{name: "restore-a.zip", id: ($id + 100), state: (if $k == "^" then "starter" else "uploaded" end), digest: (if $k == "!" then $b else $g end)}]
      + (if $k == "m" then [] else [{name: "CHECKPOINT-MANIFEST.json", id: $id, state: "uploaded", digest: ""}] end)
      + (if $k == "~" then [] else [{name: "SHA256SUMS", id: ($id + 200), state: "uploaded", digest: ""}] end))}]' <<< "$rel")
  done
  echo "${JUNK:-$rel}" > "$T/releases.json"
  out=$(HOME=$T PATH=$work/bin:$PATH /bin/bash "$here/prune-checkpoints.sh" ${ARGS:-} 2>&1)
  want=$([ "$want" = none ] || for n in $want; do echo "checkpoint-$(day "$n")"; done | sort)
  if [ "$(sort "$T/deleted" 2>/dev/null)" = "$want" ]; then echo "ok    $name"; else fails=$((fails + 1)); echo "FAIL  $name: deleted $(cat "$T/deleted" 2>/dev/null | xargs); wanted $want"; echo "$out"; fi
}
says() { case "$out" in *"$1"*) ;; *) fails=$((fails + 1)); echo "FAIL  did not say \"$1\": $out" ;; esac; }

t 'keeps 1 and 3 days ago' '2 4 5' 1 2 3 4 5
t 'a new copy today' 1 0 1 3
t 'the day after that' 4 0 1 4
t 'nothing new for a long time keeps the newest' 11 10 11
t 'only one' none 10
t 'newest has a wrong checksum' 2 0! 1 2 3
t 'newest is still uploading' none 0^ 1 2
t 'newest has no SHA256SUMS' none 0~ 1
t 'newest has no manifest' none 0m 1
t 'none complete' none 0! 1~ 2m
t 'an older one is damaged' '1 3' 0 1 2 3!
t 'dated after today' none -2 1 2 3 4; says 'after today'
t 'more to delete than expected' none 1 4 5 6 7 8 9; says 'more than the 5'
LISTED=0 t 'first time only lists' none 1 2 3 4; says "only listing: checkpoint-$(day 4)"
[ -s "$T/.ember3d/prune-listed" ] || { fails=$((fails + 1)); echo 'FAIL  first time left no note'; }
HOME=$T PATH=$work/bin:$PATH /bin/bash "$here/prune-checkpoints.sh" >/dev/null
if [ "$(sort "$T/deleted")" = "$(printf 'checkpoint-%s\n' "$(day 4)" "$(day 2)")" ]; then echo 'ok    the run after that deletes'; else fails=$((fails + 1)); echo 'FAIL  second run'; fi
LISTED=0 t 'nothing to delete is not a first time' none 1 3
[ ! -e "$T/.ember3d/prune-listed" ] || { fails=$((fails + 1)); echo 'FAIL  noted a listing with nothing in it'; }
ARGS=--dry-run t 'dry run' none 1 2 3 4; says 'would delete'
DOWN=1 t 'GitHub does not answer' none 1 2 3
JUNK='{"message":"Bad credentials"}' t 'GitHub answers something else' none 1 2 3
JUNK='<html>' t 'GitHub answers a web page' none 1 2 3
REFUSE=1 t 'GitHub refuses the delete' none 1 2 3
[ $fails = 0 ] && echo 'all passed' || { echo "$fails failed"; exit 1; }
