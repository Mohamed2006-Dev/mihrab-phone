# Nabra on-device model (speed test build): llama.cpp from the shared checkout in My_Git/nabra-eval/llama.cpp.
# Temporary integration: the model core will be split out of the app after the fixes are done.
cmake_minimum_required(VERSION 3.22.1)
project(nabra_llm CXX C)

set(LLAMA_DIR ${CMAKE_CURRENT_SOURCE_DIR}/../../../../../../nabra-eval/llama.cpp)
set(BUILD_SHARED_LIBS OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_TESTS OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_TOOLS OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_SERVER OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_COMMON OFF CACHE BOOL "" FORCE)
set(LLAMA_CURL OFF CACHE BOOL "" FORCE)
set(GGML_OPENMP OFF CACHE BOOL "" FORCE)
set(GGML_NATIVE OFF CACHE BOOL "" FORCE)
# arm64 phones since ~2018 (dotprod) — the int8 kernels of Q4_K_M depend on it for speed
set(GGML_CPU_ARM_ARCH "armv8.2-a+dotprod+fp16" CACHE STRING "" FORCE)
add_subdirectory(${LLAMA_DIR} llama-build)

add_library(nabra_llm SHARED nabra_llm.cpp)
target_compile_options(nabra_llm PRIVATE -O3 -Wno-deprecated-declarations)
target_link_libraries(nabra_llm llama ggml android log)
