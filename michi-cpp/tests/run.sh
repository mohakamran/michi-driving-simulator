#!/bin/bash
# Rule checks without graphics: the five maps side by side. One map only: tests/run.sh town; only its exams and footbridges: tests/run.sh town exam
cd "$(dirname "$0")/.." && mkdir -p build/t
o=(); p=()
for f in tests/sim_test.cpp src/sim/*.cpp; do
  x=build/t/$(basename "$f" .cpp).o; o+=("$x")
  if [ ! "$x" -nt "$f" ] || [ -n "$(find src/sim src/json.h -name '*.h' -newer "$x")" ]; then c++ -std=c++20 -O2 -Wall -Isrc/sim -c "$f" -o "$x" & p+=($!); fi
done
for i in "${p[@]}"; do wait "$i" || exit 1; done
c++ "${o[@]}" -o build/sim_test || exit 1
quick=; [ "${!#}" = exam ] && quick=exam && set -- "${@:1:$#-1}"
maps=("$@"); [ $# = 0 ] && maps=(school town country city old)
p=(); bad=0
for m in "${maps[@]}"; do ./build/sim_test "$m" $quick > "build/t/$m.log" 2>&1 & p+=($!); done
for i in "${p[@]}"; do wait "$i" || bad=1; done
for m in "${maps[@]}"; do echo "== $m"; cat "build/t/$m.log"; done
exit $bad
