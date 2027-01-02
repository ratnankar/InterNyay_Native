cmake_minimum_required(VERSION 3.22.1)
project(tinyasrjni CXX)

if(ANDROID_ABI STREQUAL "arm64-v8a")
  set(RUST_TARGET aarch64-linux-android)
elseif(ANDROID_ABI STREQUAL "armeabi-v7a")
  set(RUST_TARGET thumbv7neon-linux-androideabi)
else()
  return()
endif()

add_library(tinyasr STATIC IMPORTED)
set_target_properties(tinyasr PROPERTIES IMPORTED_LOCATION "${TINYASR_OUT}/${RUST_TARGET}/release/libtinyasr.a")

add_library(tinyasrjni SHARED tinyasr_jni.cpp)
target_include_directories(tinyasrjni PRIVATE "${CMAKE_CURRENT_SOURCE_DIR}/../../../../rust/include")
target_link_libraries(tinyasrjni PRIVATE tinyasr log m dl)
target_link_options(tinyasrjni PRIVATE "-Wl,-z,max-page-size=16384")
