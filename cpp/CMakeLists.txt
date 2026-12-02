cmake_minimum_required(VERSION 3.16)
project(serializer_benchmark_cpp LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_C_STANDARD 11)
if(NOT CMAKE_BUILD_TYPE)
  set(CMAKE_BUILD_TYPE Release)
endif()
add_compile_options($<$<COMPILE_LANGUAGE:CXX>:-O2> $<$<COMPILE_LANGUAGE:C>:-O2> -Wall)

find_package(ZLIB REQUIRED)
find_package(PkgConfig QUIET)
if(PkgConfig_FOUND)
  pkg_check_modules(LIBZSTD QUIET libzstd)
endif()
if(LIBZSTD_FOUND)
  add_compile_definitions(HAS_ZSTD=1)
  include_directories(${LIBZSTD_INCLUDE_DIRS})
  link_libraries(${LIBZSTD_LIBRARIES})
  message(STATUS "compress: libzstd REAL")
else()
  message(STATUS "compress: libzstd SKIPPED (SizeZstd will be empty)")
endif()

include(FetchContent)
FetchContent_Declare(fory
  GIT_REPOSITORY https://github.com/apache/fory.git
  GIT_TAG v1.7.7
  GIT_SHALLOW TRUE
  SOURCE_SUBDIR cpp
)
set(FORY_BUILD_TESTS OFF CACHE BOOL "" FORCE)
FetchContent_MakeAvailable(fory)
set(FETCHCONTENT_QUIET OFF)
set(CPP_TP "${CMAKE_CURRENT_SOURCE_DIR}/third_party")
set(FETCHCONTENT_BASE_DIR "${CPP_TP}/_fetch")

# ---- Dependencies (pinned) ----
# nlohmann/json
FetchContent_Declare(nlohmann_json
  GIT_REPOSITORY https://github.com/nlohmann/json.git
  GIT_TAG v3.12.0
  GIT_SHALLOW TRUE
  SOURCE_DIR ${CPP_TP}/nlohmann_json
)
set(JSON_BuildTests OFF CACHE BOOL "" FORCE)
set(JSON_Install OFF CACHE BOOL "" FORCE)

# RapidJSON (header-only)
FetchContent_Declare(rapidjson
  GIT_REPOSITORY https://github.com/Tencent/rapidjson.git
  GIT_TAG v1.1.0
  GIT_SHALLOW TRUE
  SOURCE_DIR ${CPP_TP}/rapidjson
)
set(RAPIDJSON_BUILD_DOC OFF CACHE BOOL "" FORCE)
set(RAPIDJSON_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
set(RAPIDJSON_BUILD_TESTS OFF CACHE BOOL "" FORCE)

# simdjson
FetchContent_Declare(simdjson
  GIT_REPOSITORY https://github.com/simdjson/simdjson.git
  GIT_TAG v3.13.0
  GIT_SHALLOW TRUE
  SOURCE_DIR ${CPP_TP}/simdjson
)
set(SIMDJSON_JUST_LIBRARY ON CACHE INTERNAL "")
set(SIMDJSON_BUILD_STATIC ON CACHE INTERNAL "")


# ArduinoJson
FetchContent_Declare(ArduinoJson
  GIT_REPOSITORY https://github.com/bblanchon/ArduinoJson.git
  GIT_TAG v7.4.3
  GIT_SHALLOW TRUE
  SOURCE_DIR ${CPP_TP}/ArduinoJson
)

# yyjson (C — dual C/C++ suite entry)
FetchContent_Declare(yyjson
  GIT_REPOSITORY https://github.com/ibireme/yyjson.git
  GIT_TAG 0.10.0
  GIT_SHALLOW TRUE
  SOURCE_DIR ${CPP_TP}/yyjson
)

# msgpack-c (C++ headers, MSG PACK_USE_DEFINE_MAP path)
FetchContent_Declare(msgpack
  GIT_REPOSITORY https://github.com/msgpack/msgpack-c.git
  GIT_TAG cpp-6.1.1
  GIT_SHALLOW TRUE
  SOURCE_DIR ${CPP_TP}/msgpack-c
)
set(MSGPACK_USE_BOOST OFF CACHE BOOL "" FORCE)
set(MSGPACK_BUILD_TESTS OFF CACHE BOOL "" FORCE)
set(MSGPACK_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)

# cereal
FetchContent_Declare(cereal
  GIT_REPOSITORY https://github.com/USCiLab/cereal.git
  GIT_TAG v1.3.2
  GIT_SHALLOW TRUE
  SOURCE_DIR ${CPP_TP}/cereal
)
set(BUILD_DOC OFF CACHE BOOL "" FORCE)
set(BUILD_SANDBOX OFF CACHE BOOL "" FORCE)
set(SKIP_PERFORMANCE_COMPARISON ON CACHE BOOL "" FORCE)
set(BUILD_TESTS OFF CACHE BOOL "" FORCE)

# bitsery
FetchContent_Declare(bitsery
  GIT_REPOSITORY https://github.com/fraillt/bitsery.git
  GIT_TAG v5.2.5
  GIT_SHALLOW TRUE
  SOURCE_DIR ${CPP_TP}/bitsery
)

# zpp_bits (header-only single file)
FetchContent_Declare(zpp_bits
  GIT_REPOSITORY https://github.com/eyalz800/zpp_bits.git
  GIT_TAG v4.7.6
  GIT_SHALLOW TRUE
  SOURCE_DIR ${CPP_TP}/zpp_bits
)

# jsoncons
FetchContent_Declare(jsoncons
  GIT_REPOSITORY https://github.com/danielaparker/jsoncons.git
  GIT_TAG v0.177.0
  GIT_SHALLOW TRUE
  SOURCE_DIR ${CPP_TP}/jsoncons
)


# YAS — ultra-fast binary (header-only)
FetchContent_Declare(yas
  GIT_REPOSITORY https://github.com/niXman/yas.git
  GIT_TAG 7.1.0
  GIT_SHALLOW TRUE
  SOURCE_DIR ${CPP_TP}/yas
)

# Cista++ — high-performance offset serialization
FetchContent_Declare(cista
  GIT_REPOSITORY https://github.com/felixguendling/cista.git
  GIT_TAG v0.15
  GIT_SHALLOW TRUE
  SOURCE_DIR ${CPP_TP}/cista
)

# flatbuffers (flexbuffers + builder)
FetchContent_Declare(flatbuffers
  GIT_REPOSITORY https://github.com/google/flatbuffers.git
  GIT_TAG v24.3.25
  GIT_SHALLOW TRUE
  SOURCE_DIR ${CPP_TP}/flatbuffers
)
set(FLATBUFFERS_BUILD_TESTS OFF CACHE BOOL "" FORCE)
set(FLATBUFFERS_INSTALL OFF CACHE BOOL "" FORCE)
set(FLATBUFFERS_BUILD_FLATC ON CACHE BOOL "" FORCE)

# Header-only Safetensors reader/writer. No release tag; pin the commit.
set(SAFETENSORS_CPP_TAG "af90b6c3006cdcecf8b7d7254f5f32d301728acc")
FetchContent_Declare(safetensors_cpp
  GIT_REPOSITORY https://github.com/syoyo/safetensors-cpp.git
  GIT_TAG ${SAFETENSORS_CPP_TAG}
  GIT_SHALLOW FALSE
  SOURCE_DIR ${CPP_TP}/safetensors-cpp
)
FetchContent_GetProperties(safetensors_cpp)
if(NOT safetensors_cpp_POPULATED)
  FetchContent_Populate(safetensors_cpp)
endif()

message(STATUS "Fetching C++ serializer dependencies (first run may take several minutes)...")
FetchContent_MakeAvailable(
  nlohmann_json rapidjson simdjson ArduinoJson yyjson msgpack cereal bitsery zpp_bits jsoncons yas cista flatbuffers
)

# gld-kiln has a Makefile, not CMake. Fetch the tag and compile the library sources.
FetchContent_Declare(gld_kiln
  GIT_REPOSITORY https://github.com/leo-gan/gld-kiln-cpp.git
  GIT_TAG 0.2.1
  GIT_SHALLOW FALSE
  SOURCE_DIR ${CPP_TP}/gld-kiln-cpp
)
FetchContent_GetProperties(gld_kiln)
if(NOT gld_kiln_POPULATED)
  FetchContent_Populate(gld_kiln)
endif()
set(GLD_KILN_DIR "${CPP_TP}/gld-kiln-cpp")
add_library(gld_kiln STATIC
  ${GLD_KILN_DIR}/src/hashing.cpp
  ${GLD_KILN_DIR}/src/json.cpp
  ${GLD_KILN_DIR}/src/json_scan.cpp
  ${GLD_KILN_DIR}/src/schema.cpp
  ${GLD_KILN_DIR}/src/schema_json.cpp
  ${GLD_KILN_DIR}/src/value.cpp
  ${GLD_KILN_DIR}/src/value_access.cpp
  ${GLD_KILN_DIR}/src/tensor_encode.cpp
  ${GLD_KILN_DIR}/src/tensor_decode.cpp
  ${GLD_KILN_DIR}/src/tensor_names.cpp
  ${GLD_KILN_DIR}/src/tensor_check.cpp
  ${GLD_KILN_DIR}/src/frozen_encode.cpp
  ${GLD_KILN_DIR}/src/frozen_write.cpp
  ${GLD_KILN_DIR}/src/frozen_decode.cpp
  ${GLD_KILN_DIR}/src/codegen.cpp
  ${GLD_KILN_DIR}/src/codegen_util.cpp
)
target_include_directories(gld_kiln
  PUBLIC ${GLD_KILN_DIR}/include
  PRIVATE ${GLD_KILN_DIR}/src
)

# rapidjson does not always export a target on old tags — ensure include
if(NOT TARGET rapidjson)
  add_library(rapidjson INTERFACE)
  target_include_directories(rapidjson INTERFACE ${CPP_TP}/rapidjson/include)
endif()

# zpp_bits header path
add_library(zpp_bits_hdr INTERFACE)
target_include_directories(zpp_bits_hdr INTERFACE ${CPP_TP}/zpp_bits)

add_library(yas_hdr INTERFACE)
target_include_directories(yas_hdr INTERFACE ${CPP_TP}/yas/include)

# glaze — last C++20 release (v3+ requires C++23 / GCC 12+)
FetchContent_Declare(glaze
  GIT_REPOSITORY https://github.com/stephenberry/glaze.git
  GIT_TAG v2.9.5
  GIT_SHALLOW TRUE
  SOURCE_DIR ${CPP_TP}/glaze
)
set(glaze_ENABLE_AVX2 OFF CACHE BOOL "" FORCE)
FetchContent_MakeAvailable(glaze)

FetchContent_Declare(yaml_cpp
  GIT_REPOSITORY https://github.com/jbeder/yaml-cpp.git
  GIT_TAG yaml-cpp-0.9.0
  GIT_SHALLOW TRUE
  SOURCE_DIR ${CPP_TP}/yaml-cpp
)
set(YAML_CPP_BUILD_TESTS OFF CACHE BOOL "" FORCE)
set(YAML_CPP_BUILD_TOOLS OFF CACHE BOOL "" FORCE)
set(YAML_CPP_INSTALL OFF CACHE BOOL "" FORCE)
FetchContent_MakeAvailable(yaml_cpp)

add_library(cista_hdr INTERFACE)
target_include_directories(cista_hdr INTERFACE ${CPP_TP}/cista/include)
# single-header layout fallback
if(EXISTS ${CPP_TP}/cista/include/cista.h)
  # ok
elseif(EXISTS ${CPP_TP}/cista/cista.h)
  target_include_directories(cista_hdr INTERFACE ${CPP_TP}/cista)
endif()


# ---- Harness ----
set(BENCH_SOURCES
  src/main.cpp
  src/data_v2.cpp
  src/csv_log.cpp
  src/schedule.cpp
  src/cells.cpp
  src/register.cpp
  src/serializers/ser_json.cpp
  src/serializers/ser_glaze.cpp
  src/serializers/ser_binary.cpp
  src/serializers/ser_jsoncons.cpp
  src/serializers/ser_cereal.cpp
  src/serializers/ser_bitsery.cpp
  src/serializers/ser_zpp_bits.cpp
  src/serializers/ser_fory.cpp
  src/serializers/ser_nlohmann_bin.cpp
  src/serializers/ser_yas.cpp
  src/serializers/ser_cista.cpp
  src/serializers/ser_avro.cpp
  src/serializers/ser_avro_c.cpp
  src/serializers/ser_thrift.cpp
  src/serializers/ser_boost.cpp
  src/serializers/ser_capnp.cpp
  src/serializers/ser_schema.cpp
  src/serializers/ser_yaml.cpp
  src/serializers/ser_columnar.cpp
  src/serializers/ser_sbe.cpp
  src/serializers/ser_dagr.cpp
  src/serializers/ser_highfive.cpp
  src/serializers/ser_kiln.cpp
  src/serializers/ser_kiln_asm.cpp
  src/serializers/ser_safetensors.cpp
)

# ---- Optional: official Google libprotobuf (suite sysroot or system) ----
set(PB_SYSROOT "${CPP_TP}/protobuf-sysroot")
set(PB_SYSROOT_PROTOC "${PB_SYSROOT}/usr/bin/protoc")
set(PB_SYSROOT_INC "${PB_SYSROOT}/usr/include")
set(PB_SYSROOT_LIBDIR "${PB_SYSROOT}/usr/lib/x86_64-linux-gnu")
set(PB_SYSROOT_LIB "${PB_SYSROOT_LIBDIR}/libprotobuf.a")
set(BENCH_HAS_LIBPROTOBUF 0)
set(BENCH_PROTOC "")
if(EXISTS "${PB_SYSROOT_PROTOC}" AND EXISTS "${PB_SYSROOT_INC}/google/protobuf/message.h" AND EXISTS "${PB_SYSROOT_LIB}")
  set(BENCH_HAS_LIBPROTOBUF 1)
  set(BENCH_PROTOC "${PB_SYSROOT_PROTOC}")
  set(BENCH_PROTOBUF_INC "${PB_SYSROOT_INC}")
  set(BENCH_PROTOBUF_LIB "${PB_SYSROOT_LIB}")
  set(BENCH_PROTOBUF_LIBDIR "${PB_SYSROOT_LIBDIR}")
  message(STATUS "serializer: protobuf (libprotobuf) REAL via sysroot ${PB_SYSROOT}")
else()
  find_package(Protobuf QUIET)
  if(Protobuf_FOUND AND Protobuf_PROTOC_EXECUTABLE)
    set(BENCH_HAS_LIBPROTOBUF 1)
    set(BENCH_PROTOC "${Protobuf_PROTOC_EXECUTABLE}")
    set(BENCH_PROTOBUF_INC "${Protobuf_INCLUDE_DIRS}")
    set(BENCH_PROTOBUF_LIB "${Protobuf_LIBRARIES}")
    message(STATUS "serializer: protobuf (libprotobuf) REAL via find_package")
  else()
    message(STATUS "serializer: protobuf (libprotobuf) SKIPPED — run cpp/scripts/setup-protobuf-sysroot.sh")
  endif()
endif()

if(BENCH_HAS_LIBPROTOBUF)
  set(PB_PROTO "${CMAKE_CURRENT_SOURCE_DIR}/../schemas/v2/protobuf/benchmark_v2.proto")
  set(PB_GEN_DIR "${CMAKE_CURRENT_BINARY_DIR}/generated")
  file(MAKE_DIRECTORY ${PB_GEN_DIR})
  set(PB_GEN_CC "${PB_GEN_DIR}/benchmark_v2.pb.cc")
  set(PB_GEN_H "${PB_GEN_DIR}/benchmark_v2.pb.h")
  add_custom_command(
    OUTPUT ${PB_GEN_CC} ${PB_GEN_H}
    COMMAND ${CMAKE_COMMAND} -E env
            "LD_LIBRARY_PATH=${BENCH_PROTOBUF_LIBDIR}:$ENV{LD_LIBRARY_PATH}"
            ${BENCH_PROTOC}
            --cpp_out=${PB_GEN_DIR}
            -I ${CMAKE_CURRENT_SOURCE_DIR}/../schemas/v2/protobuf
            ${PB_PROTO}
    DEPENDS ${PB_PROTO}
    COMMENT "Generating libprotobuf C++ stubs from benchmark_v2.proto"
    VERBATIM
  )
  list(APPEND BENCH_SOURCES src/serializers/ser_protobuf_lib.cpp ${PB_GEN_CC})
endif()

# ---- Dagr (header-only; generated by `dagr build` in schemas/v2/dagr into dagr_gen/) ----
set(DAGR_GEN_INCLUDE ${CMAKE_CURRENT_SOURCE_DIR}/dagr_gen/include)
set(DAGR_RECEIPT ${CMAKE_CURRENT_SOURCE_DIR}/../schemas/v2/dagr/dagr.lock.json)
set(DAGR_TOOL_VERSION "unknown")
if(EXISTS ${DAGR_RECEIPT})
  file(READ ${DAGR_RECEIPT} _dagr_receipt)
  string(JSON _dagr_tool GET "${_dagr_receipt}" provenance tool_version)   # "dagr 2026.10.1"
  string(REGEX REPLACE "^dagr " "" DAGR_TOOL_VERSION "${_dagr_tool}")
endif()
set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS ${DAGR_RECEIPT})

set(BENCH_HAS_HIGHFIVE 0)
if(PkgConfig_FOUND)
  pkg_check_modules(HDF5 QUIET hdf5)
endif()
if(HDF5_FOUND)
  FetchContent_Declare(highfive
    GIT_REPOSITORY https://github.com/highfive-devs/highfive.git
    GIT_TAG v2.10.1
    GIT_SHALLOW TRUE
  )
  FetchContent_GetProperties(highfive)
  if(NOT highfive_POPULATED)
    FetchContent_Populate(highfive)
  endif()
  set(BENCH_HAS_HIGHFIVE 1)
  message(STATUS "serializer: highfive REAL (HDF5 ${HDF5_VERSION})")
else()
  message(STATUS "serializer: highfive SKIPPED (libhdf5 not found)")
endif()

add_executable(serializer_benchmark_cpp ${BENCH_SOURCES})
set_source_files_properties(src/serializers/ser_sbe.cpp PROPERTIES COMPILE_OPTIONS "-Wno-macro-redefined")

target_include_directories(serializer_benchmark_cpp PRIVATE ${DAGR_GEN_INCLUDE})
target_compile_definitions(serializer_benchmark_cpp PRIVATE DAGR_TOOL_VERSION="${DAGR_TOOL_VERSION}")
target_include_directories(serializer_benchmark_cpp BEFORE PRIVATE
  ${CPP_TP}/safetensors-cpp
  ${CPP_TP}/flatbuffers/include
  ${CMAKE_CURRENT_SOURCE_DIR}/include
  ${CMAKE_CURRENT_SOURCE_DIR}/gen/sbe
  ${CPP_TP}/rapidjson/include
  ${CPP_TP}/zpp_bits
  ${CPP_TP}/msgpack-c/include
  ${CMAKE_CURRENT_BINARY_DIR}/generated
)
if(BENCH_HAS_HIGHFIVE)
  target_compile_definitions(serializer_benchmark_cpp PRIVATE HAS_HIGHFIVE=1)
  target_include_directories(serializer_benchmark_cpp PRIVATE
    ${highfive_SOURCE_DIR}/include ${HDF5_INCLUDE_DIRS})
  target_link_directories(serializer_benchmark_cpp PRIVATE ${HDF5_LIBRARY_DIRS})
  target_link_libraries(serializer_benchmark_cpp PRIVATE ${HDF5_LIBRARIES})
endif()

target_link_libraries(serializer_benchmark_cpp PRIVATE
  fory::serialization
  nlohmann_json::nlohmann_json
  glaze::glaze
  simdjson
  ArduinoJson
  yyjson
  cereal::cereal
  Bitsery::bitsery
  jsoncons
  flatbuffers
  zpp_bits_hdr
  yas_hdr
  cista_hdr
  gld_kiln
  pthread
  ZLIB::ZLIB
  yaml-cpp::yaml-cpp
)

if(BENCH_HAS_LIBPROTOBUF)
  target_compile_definitions(serializer_benchmark_cpp PRIVATE HAS_LIBPROTOBUF=1)
  target_include_directories(serializer_benchmark_cpp PRIVATE ${BENCH_PROTOBUF_INC})
  target_link_libraries(serializer_benchmark_cpp PRIVATE ${BENCH_PROTOBUF_LIB} pthread)
  # BUILD_RPATH is combined with Arrow after both targets exist.
else()
  target_compile_definitions(serializer_benchmark_cpp PRIVATE HAS_LIBPROTOBUF=0)
  # Stub factory when official runtime is unavailable
  target_sources(serializer_benchmark_cpp PRIVATE src/serializers/ser_protobuf_lib_stub.cpp)
endif()

# msgpack-cxx is header-only in cpp-6.x
if(TARGET msgpack-cxx)
  target_link_libraries(serializer_benchmark_cpp PRIVATE msgpack-cxx)
elseif(TARGET msgpackc-cxx)
  target_link_libraries(serializer_benchmark_cpp PRIVATE msgpackc-cxx)
endif()

# Generate flatbuffers headers when flatc is available
if(TARGET flatc)
  set(FBS ${CMAKE_CURRENT_SOURCE_DIR}/schemas/benchmark.fbs)
  set(GEN_DIR ${CMAKE_CURRENT_BINARY_DIR}/generated)
  file(MAKE_DIRECTORY ${GEN_DIR})
  add_custom_command(
    OUTPUT ${GEN_DIR}/benchmark_generated.h
    COMMAND flatc --cpp -o ${GEN_DIR} ${FBS}
    DEPENDS flatc ${FBS}
    COMMENT "Generating FlatBuffers C++ headers"
  )
  add_custom_target(cpp_fbs_gen DEPENDS ${GEN_DIR}/benchmark_generated.h)
  add_dependencies(serializer_benchmark_cpp cpp_fbs_gen)
  target_compile_definitions(serializer_benchmark_cpp PRIVATE HAS_FLATBUFFERS_GENERATED=1)
endif()

# ---- Tests ----
set(TEST_SOURCES
  tests/test_roundtrip.cpp
  src/data_v2.cpp
  src/schedule.cpp
  src/register.cpp
  src/serializers/ser_json.cpp
  src/serializers/ser_glaze.cpp
  src/serializers/ser_binary.cpp
  src/serializers/ser_jsoncons.cpp
  src/serializers/ser_cereal.cpp
  src/serializers/ser_bitsery.cpp
  src/serializers/ser_zpp_bits.cpp
  src/serializers/ser_fory.cpp
  src/serializers/ser_nlohmann_bin.cpp
  src/serializers/ser_yas.cpp
  src/serializers/ser_cista.cpp
  src/serializers/ser_avro.cpp
  src/serializers/ser_avro_c.cpp
  src/serializers/ser_thrift.cpp
  src/serializers/ser_boost.cpp
  src/serializers/ser_capnp.cpp
  src/serializers/ser_schema.cpp
  src/serializers/ser_yaml.cpp
  src/serializers/ser_columnar.cpp
  src/serializers/ser_sbe.cpp
  tests/test_columnar.cpp
  tests/test_graph.cpp
  src/serializers/ser_dagr.cpp
  src/serializers/ser_highfive.cpp
  src/serializers/ser_kiln.cpp
  src/serializers/ser_kiln_asm.cpp
  src/serializers/ser_safetensors.cpp
)
if(BENCH_HAS_LIBPROTOBUF)
  list(APPEND TEST_SOURCES src/serializers/ser_protobuf_lib.cpp ${PB_GEN_CC})
else()
  list(APPEND TEST_SOURCES src/serializers/ser_protobuf_lib_stub.cpp)
endif()
add_executable(cpp_serializer_tests ${TEST_SOURCES})
target_include_directories(cpp_serializer_tests PRIVATE ${DAGR_GEN_INCLUDE})
target_compile_definitions(cpp_serializer_tests PRIVATE DAGR_TOOL_VERSION="${DAGR_TOOL_VERSION}")
target_include_directories(cpp_serializer_tests BEFORE PRIVATE
  ${CPP_TP}/safetensors-cpp
  ${CPP_TP}/flatbuffers/include
  ${CMAKE_CURRENT_SOURCE_DIR}/include
  ${CMAKE_CURRENT_SOURCE_DIR}/gen/sbe
  ${CPP_TP}/rapidjson/include
  ${CPP_TP}/zpp_bits
  ${CPP_TP}/msgpack-c/include
  ${CMAKE_CURRENT_BINARY_DIR}/generated
)
target_link_libraries(cpp_serializer_tests PRIVATE
  fory::serialization
  nlohmann_json::nlohmann_json
  glaze::glaze
  simdjson
  ArduinoJson
  yyjson
  cereal::cereal
  Bitsery::bitsery
  jsoncons
  flatbuffers
  zpp_bits_hdr
  yas_hdr
  cista_hdr
  gld_kiln
  pthread
  ZLIB::ZLIB
  yaml-cpp::yaml-cpp
)
if(BENCH_HAS_HIGHFIVE)
  target_compile_definitions(cpp_serializer_tests PRIVATE HAS_HIGHFIVE=1)
  target_include_directories(cpp_serializer_tests PRIVATE
    ${highfive_SOURCE_DIR}/include ${HDF5_INCLUDE_DIRS})
  target_link_directories(cpp_serializer_tests PRIVATE ${HDF5_LIBRARY_DIRS})
  target_link_libraries(cpp_serializer_tests PRIVATE ${HDF5_LIBRARIES})
endif()
set(KILN_ASM_BENCH_DIR "${CMAKE_CURRENT_SOURCE_DIR}/../build/kiln-asm")
if(EXISTS "${KILN_ASM_BENCH_DIR}/include/kiln_asm_bench.h" AND EXISTS "${KILN_ASM_BENCH_DIR}/libkiln_asm_bench.a")
  message(STATUS "serializer: gld-kiln-asm REAL (${KILN_ASM_BENCH_DIR})")
  target_compile_definitions(serializer_benchmark_cpp PRIVATE HAS_KILN_ASM=1)
  target_compile_definitions(cpp_serializer_tests PRIVATE HAS_KILN_ASM=1)
  target_include_directories(serializer_benchmark_cpp PRIVATE "${KILN_ASM_BENCH_DIR}/include")
  target_include_directories(cpp_serializer_tests PRIVATE "${KILN_ASM_BENCH_DIR}/include")
  target_link_libraries(serializer_benchmark_cpp PRIVATE "${KILN_ASM_BENCH_DIR}/libkiln_asm_bench.a")
  target_link_libraries(cpp_serializer_tests PRIVATE "${KILN_ASM_BENCH_DIR}/libkiln_asm_bench.a")
else()
  message(STATUS "serializer: gld-kiln-asm SKIPPED (run scripts/build-kiln-asm-bench.sh)")
  target_compile_definitions(serializer_benchmark_cpp PRIVATE HAS_KILN_ASM=0)
  target_compile_definitions(cpp_serializer_tests PRIVATE HAS_KILN_ASM=0)
endif()
if(TARGET msgpack-cxx)
  target_link_libraries(cpp_serializer_tests PRIVATE msgpack-cxx)
elseif(TARGET msgpackc-cxx)
  target_link_libraries(cpp_serializer_tests PRIVATE msgpackc-cxx)
endif()
if(BENCH_HAS_LIBPROTOBUF)
  target_compile_definitions(cpp_serializer_tests PRIVATE HAS_LIBPROTOBUF=1)
  target_include_directories(cpp_serializer_tests PRIVATE ${BENCH_PROTOBUF_INC})
  target_link_libraries(cpp_serializer_tests PRIVATE ${BENCH_PROTOBUF_LIB} pthread)
else()
  target_compile_definitions(cpp_serializer_tests PRIVATE HAS_LIBPROTOBUF=0)
endif()

# ---- Optional: Boost.Serialization ----
find_package(Boost QUIET COMPONENTS serialization)
find_library(BOOST_SERIALIZATION_LIB NAMES boost_serialization boost_serialization-mt)
if(Boost_FOUND AND BOOST_SERIALIZATION_LIB)
  if(NOT TARGET Boost::serialization)
    add_library(Boost::serialization UNKNOWN IMPORTED)
    set_target_properties(Boost::serialization PROPERTIES IMPORTED_LOCATION "${BOOST_SERIALIZATION_LIB}")
    if(Boost_INCLUDE_DIRS)
      set_target_properties(Boost::serialization PROPERTIES INTERFACE_INCLUDE_DIRECTORIES "${Boost_INCLUDE_DIRS}")
    endif()
  endif()
  message(STATUS "serializer: boost_serialization REAL")
  target_compile_definitions(serializer_benchmark_cpp PRIVATE HAS_BOOST_SERIALIZATION=1)
  target_compile_definitions(cpp_serializer_tests PRIVATE HAS_BOOST_SERIALIZATION=1)
  target_link_libraries(serializer_benchmark_cpp PRIVATE Boost::serialization)
  target_link_libraries(cpp_serializer_tests PRIVATE Boost::serialization)
else()
  # Still compile ser_boost.cpp only when found — use empty stub otherwise
  message(STATUS "serializer: boost_serialization SKIPPED (install libboost-serialization-dev)")
  target_compile_definitions(serializer_benchmark_cpp PRIVATE HAS_BOOST_SERIALIZATION=0)
  target_compile_definitions(cpp_serializer_tests PRIVATE HAS_BOOST_SERIALIZATION=0)
endif()

# ---- Optional: avro-c (prefer monorepo C third_party static lib) ----
set(AVRO_C_ROOT "${CMAKE_CURRENT_SOURCE_DIR}/../c/third_party")
set(AVRO_C_LIB "${AVRO_C_ROOT}/_build/avro-c/src/libavro.a")
set(AVRO_C_INC "${AVRO_C_ROOT}/avro/lang/c/src")
if(EXISTS "${AVRO_C_LIB}" AND EXISTS "${AVRO_C_INC}/avro.h")
  message(STATUS "serializer: avro_c REAL (${AVRO_C_LIB})")
  target_compile_definitions(serializer_benchmark_cpp PRIVATE HAS_AVRO_C=1)
  target_compile_definitions(cpp_serializer_tests PRIVATE HAS_AVRO_C=1)
  target_include_directories(serializer_benchmark_cpp PRIVATE ${AVRO_C_INC})
  target_include_directories(cpp_serializer_tests PRIVATE ${AVRO_C_INC})
  set(_avro_link ${AVRO_C_LIB} z lzma m)
  if(EXISTS "${AVRO_C_ROOT}/_prefix/lib/libjansson.a")
    list(APPEND _avro_link ${AVRO_C_ROOT}/_prefix/lib/libjansson.a)
  else()
    list(APPEND _avro_link jansson)
  endif()
  target_link_libraries(serializer_benchmark_cpp PRIVATE ${_avro_link})
  target_link_libraries(cpp_serializer_tests PRIVATE ${_avro_link})
else()
  message(STATUS "serializer: avro_c SKIPPED (build c/ third_party avro first: c/scripts/fetch-and-build-deps.sh)")
  target_compile_definitions(serializer_benchmark_cpp PRIVATE HAS_AVRO_C=0)
  target_compile_definitions(cpp_serializer_tests PRIVATE HAS_AVRO_C=0)
endif()


# ---- Optional: Cap'n Proto (FetchContent) ----
option(BENCH_CPP_CAPNP "Build Cap'n Proto serializer (FetchContent)" ON)
if(BENCH_CPP_CAPNP)
  FetchContent_Declare(capnproto
    GIT_REPOSITORY https://github.com/capnproto/capnproto.git
    GIT_TAG v1.0.2
    GIT_SHALLOW TRUE
    SOURCE_DIR ${CPP_TP}/capnproto
  )
  set(BUILD_TESTING OFF CACHE BOOL "" FORCE)
  FetchContent_GetProperties(capnproto)
  if(NOT capnproto_POPULATED)
    FetchContent_Populate(capnproto)
    add_subdirectory(${capnproto_SOURCE_DIR}/c++ ${capnproto_BINARY_DIR} EXCLUDE_FROM_ALL)
  endif()
  if(TARGET capnp AND TARGET kj AND TARGET capnp_tool AND TARGET capnpc_cpp)
    message(STATUS "serializer: capnproto REAL")
    set(CAPNP_SCHEMA ${CMAKE_CURRENT_SOURCE_DIR}/schemas/benchmark.capnp)
    set(CAPNP_GEN_DIR ${CMAKE_CURRENT_BINARY_DIR}/generated)
    file(MAKE_DIRECTORY ${CAPNP_GEN_DIR})
    add_custom_command(
      OUTPUT ${CAPNP_GEN_DIR}/benchmark.capnp.h ${CAPNP_GEN_DIR}/benchmark.capnp.c++
      COMMAND ${CMAKE_COMMAND} -E make_directory ${CAPNP_GEN_DIR}
      COMMAND $<TARGET_FILE:capnp_tool>
              compile
              -o$<TARGET_FILE:capnpc_cpp>:${CAPNP_GEN_DIR}
              --src-prefix=${CMAKE_CURRENT_SOURCE_DIR}/schemas
              ${CAPNP_SCHEMA}
      DEPENDS capnp_tool capnpc_cpp ${CAPNP_SCHEMA}
      COMMENT "Generating Cap'n Proto C++ for benchmark.capnp"
      VERBATIM
    )
    add_custom_target(cpp_capnp_gen DEPENDS ${CAPNP_GEN_DIR}/benchmark.capnp.h ${CAPNP_GEN_DIR}/benchmark.capnp.c++)
    target_sources(serializer_benchmark_cpp PRIVATE ${CAPNP_GEN_DIR}/benchmark.capnp.c++)
    target_sources(cpp_serializer_tests PRIVATE ${CAPNP_GEN_DIR}/benchmark.capnp.c++)
    add_dependencies(serializer_benchmark_cpp cpp_capnp_gen)
    add_dependencies(cpp_serializer_tests cpp_capnp_gen)
    target_compile_definitions(serializer_benchmark_cpp PRIVATE HAS_CAPNP=1)
    target_compile_definitions(cpp_serializer_tests PRIVATE HAS_CAPNP=1)
    target_include_directories(serializer_benchmark_cpp PRIVATE ${CAPNP_GEN_DIR})
    target_include_directories(cpp_serializer_tests PRIVATE ${CAPNP_GEN_DIR})
    target_link_libraries(serializer_benchmark_cpp PRIVATE capnp kj)
    target_link_libraries(cpp_serializer_tests PRIVATE capnp kj)
  else()
    message(STATUS "serializer: capnproto SKIPPED (targets missing)")
    target_compile_definitions(serializer_benchmark_cpp PRIVATE HAS_CAPNP=0)
    target_compile_definitions(cpp_serializer_tests PRIVATE HAS_CAPNP=0)
  endif()
else()
  message(STATUS "serializer: capnproto disabled (BENCH_CPP_CAPNP=OFF)")
  target_compile_definitions(serializer_benchmark_cpp PRIVATE HAS_CAPNP=0)
  target_compile_definitions(cpp_serializer_tests PRIVATE HAS_CAPNP=0)
endif()


enable_testing()
add_test(NAME cpp_roundtrip COMMAND cpp_serializer_tests)

# ---- Optional: Apache Arrow / Parquet / ORC (prebuilt prefix, never FetchContent) ----
set(BENCH_HAS_ARROW 0)
set(ARROW_ROOT_CAND "")
if(DEFINED ARROW_ROOT AND NOT "${ARROW_ROOT}" STREQUAL "")
  set(ARROW_ROOT_CAND "${ARROW_ROOT}")
elseif(DEFINED ENV{ARROW_ROOT} AND NOT "$ENV{ARROW_ROOT}" STREQUAL "")
  set(ARROW_ROOT_CAND "$ENV{ARROW_ROOT}")
endif()
if(ARROW_ROOT_CAND)
  set(_arrow_inc "${ARROW_ROOT_CAND}/include/arrow/api.h")
  if(EXISTS "${ARROW_ROOT_CAND}/lib/x86_64-linux-gnu/libarrow.so")
    set(ARROW_LIBDIR "${ARROW_ROOT_CAND}/lib/x86_64-linux-gnu")
  elseif(EXISTS "${ARROW_ROOT_CAND}/lib/libarrow.so")
    set(ARROW_LIBDIR "${ARROW_ROOT_CAND}/lib")
  else()
    set(ARROW_LIBDIR "")
  endif()
  if(EXISTS "${_arrow_inc}" AND NOT "${ARROW_LIBDIR}" STREQUAL ""
     AND EXISTS "${ARROW_LIBDIR}/libparquet.so" AND EXISTS "${ARROW_LIBDIR}/libthrift.so")
    set(BENCH_HAS_ARROW 1)
    set(ARROW_INCLUDE "${ARROW_ROOT_CAND}/include")
    message(STATUS "serializer: arrow/parquet/orc REAL via ${ARROW_ROOT_CAND} (prebuilt package, not FetchContent)")
  else()
    message(STATUS "serializer: arrow SKIPPED (ARROW_ROOT=${ARROW_ROOT_CAND} missing headers or libs)")
  endif()
else()
  message(STATUS "serializer: arrow SKIPPED (set -DARROW_ROOT=prefix; columnar rows omitted)")
endif()

if(BENCH_HAS_ARROW)
  target_compile_definitions(serializer_benchmark_cpp PRIVATE HAS_ARROW=1)
  target_compile_definitions(cpp_serializer_tests PRIVATE HAS_ARROW=1)
  target_include_directories(serializer_benchmark_cpp PRIVATE "${ARROW_INCLUDE}")
  target_include_directories(cpp_serializer_tests PRIVATE "${ARROW_INCLUDE}")
  target_link_libraries(serializer_benchmark_cpp PRIVATE
    "${ARROW_LIBDIR}/libparquet.so" "${ARROW_LIBDIR}/libarrow.so" "${ARROW_LIBDIR}/libthrift.so")
  target_link_libraries(cpp_serializer_tests PRIVATE
    "${ARROW_LIBDIR}/libparquet.so" "${ARROW_LIBDIR}/libarrow.so" "${ARROW_LIBDIR}/libthrift.so")
  # Old-style RPATH so libarrow/libthrift needed by libparquet resolve without LD_LIBRARY_PATH.
  target_link_options(serializer_benchmark_cpp PRIVATE "LINKER:--disable-new-dtags")
  target_link_options(cpp_serializer_tests PRIVATE "LINKER:--disable-new-dtags")
else()
  target_compile_definitions(serializer_benchmark_cpp PRIVATE HAS_ARROW=0)
  target_compile_definitions(cpp_serializer_tests PRIVATE HAS_ARROW=0)
endif()

set(_bench_rpath "")
if(BENCH_HAS_LIBPROTOBUF AND BENCH_PROTOBUF_LIBDIR)
  list(APPEND _bench_rpath "${BENCH_PROTOBUF_LIBDIR}")
endif()
if(BENCH_HAS_ARROW)
  list(APPEND _bench_rpath "${ARROW_LIBDIR}")
endif()
if(_bench_rpath)
  list(JOIN _bench_rpath ":" _bench_rpath_str)
  set_target_properties(serializer_benchmark_cpp PROPERTIES
    BUILD_RPATH "${_bench_rpath_str}"
    INSTALL_RPATH "${_bench_rpath_str}")
  set_target_properties(cpp_serializer_tests PROPERTIES
    BUILD_RPATH "${_bench_rpath_str}"
    INSTALL_RPATH "${_bench_rpath_str}")
endif()

message(STATUS "C++ serializer benchmark configured (columnar codecs optional on ARROW_ROOT)")
