cmake_minimum_required(VERSION 3.22.1)
project("airbeatsoboe")

find_package(oboe REQUIRED CONFIG)
find_library(log-lib log)

add_library(airbeatsoboe SHARED
  AirBeatsOboeEngine.cpp
  airbeats_oboe_jni.cpp
)

target_link_libraries(airbeatsoboe
  oboe::oboe
  ${log-lib}
)
