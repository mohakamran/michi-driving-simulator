#!/bin/bash
# Rule checks without graphics.
cd "$(dirname "$0")/.." && mkdir -p build
c++ -std=c++20 -O2 -Wall -Isrc/sim tests/sim_test.cpp src/sim/*.cpp -o build/sim_test && ./build/sim_test
