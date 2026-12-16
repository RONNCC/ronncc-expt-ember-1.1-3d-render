cd /app/src/living
still() { node render-shot.mjs --shot $1 --t0 $2 --t1 $(node -e "console.log(+process.argv[1]+0.0334)" $2) --res 960x480 --out out/stills/$1_$2 --gpu swiftshader 2>&1 | grep -v "^rendering\|wrote" ; }
for spec in "$@"; do still ${spec%@*} ${spec#*@}; done
