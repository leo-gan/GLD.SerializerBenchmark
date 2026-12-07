cmake_minimum_required(VERSION 3.14)
project(serializer_benchmark_c C CXX)
set(CMAKE_C_STANDARD 11)
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
if(NOT CMAKE_BUILD_TYPE)
  set(CMAKE_BUILD_TYPE Release)
endif()
add_compile_options(-O2 -Wall -Wno-unused-function)

set(TP ${CMAKE_CURRENT_SOURCE_DIR}/third_party)
set(TP_BUILD ${TP}/_build)
set(TP_PREFIX ${TP}/_prefix)

set(HARNESS_SOURCES
  src/run_v2.c
  src/schedule.c
  src/csv_log.c
  src/compress.c
  src/batch_cell.c
  src/optional_io.c
  src/register_serializers.c
)
set(SER_SOURCES
  src/data.c
  src/v2_codec.c
  src/serializers/ser_custom_binary.c
)
set(VENDOR_SOURCES "")
set(BENCH_LIBS m)
find_package(ZLIB REQUIRED)
list(APPEND BENCH_LIBS ZLIB::ZLIB)
find_package(PkgConfig QUIET)
if(PkgConfig_FOUND)
  pkg_check_modules(LIBZSTD QUIET libzstd)
  pkg_check_modules(JSONC QUIET json-c)
  pkg_check_modules(HDF5 QUIET hdf5)
endif()
if(LIBZSTD_FOUND)
  list(APPEND BENCH_LIBS ${LIBZSTD_LIBRARIES})
  add_compile_definitions(HAS_ZSTD=1)
  message(STATUS "compress: libzstd REAL")
else()
  message(STATUS "compress: libzstd SKIPPED (SizeZstd will be empty)")
endif()
set(BENCH_INCLUDES
  ${CMAKE_CURRENT_SOURCE_DIR}/include
  ${CMAKE_CURRENT_SOURCE_DIR}/src
)
if(LIBZSTD_FOUND)
  list(APPEND BENCH_INCLUDES ${LIBZSTD_INCLUDE_DIRS})
endif()
add_compile_definitions(HAS_CUSTOM_BINARY=1)

if(EXISTS ${TP}/cJSON/cJSON.c)
  list(APPEND VENDOR_SOURCES ${TP}/cJSON/cJSON.c)
  list(APPEND SER_SOURCES src/serializers/ser_cjson.c)
  list(APPEND BENCH_INCLUDES ${TP}/cJSON)
  add_compile_definitions(HAS_CJSON=1)
  message(STATUS "serializer: cJSON REAL")
endif()

if(EXISTS ${TP}/yyjson/src/yyjson.c)
  list(APPEND VENDOR_SOURCES ${TP}/yyjson/src/yyjson.c)
  list(APPEND SER_SOURCES src/serializers/ser_yyjson.c)
  list(APPEND BENCH_INCLUDES ${TP}/yyjson/src)
  add_compile_definitions(HAS_YYJSON=1)
  message(STATUS "serializer: yyjson REAL")
endif()

if(EXISTS ${TP_BUILD}/parson_pref/libparson_pref.a)
  list(APPEND SER_SOURCES src/serializers/ser_parson.c)
  list(APPEND BENCH_INCLUDES ${TP}/parson)
  list(APPEND BENCH_LIBS ${TP_BUILD}/parson_pref/libparson_pref.a)
  add_compile_definitions(HAS_PARSON=1)
  message(STATUS "serializer: parson REAL (prefixed)")
endif()

if(EXISTS ${TP_PREFIX}/lib/libjansson.a)
  list(APPEND SER_SOURCES src/serializers/ser_jansson.c)
  list(APPEND BENCH_INCLUDES ${TP_PREFIX}/include)
  list(APPEND BENCH_LIBS ${TP_PREFIX}/lib/libjansson.a)
  add_compile_definitions(HAS_JANSSON=1)
  message(STATUS "serializer: jansson REAL")
endif()

if(HDF5_FOUND)
  list(APPEND SER_SOURCES src/serializers/ser_hdf5.c)
  list(APPEND BENCH_INCLUDES ${HDF5_INCLUDE_DIRS})
  list(APPEND BENCH_LIBS ${HDF5_LIBRARIES})
  if(HDF5_LIBRARY_DIRS)
    link_directories(${HDF5_LIBRARY_DIRS})
  endif()
  add_compile_definitions(HAS_HDF5=1)
  message(STATUS "serializer: hdf5 REAL")
endif()
if(JSONC_FOUND)
  list(APPEND SER_SOURCES src/serializers/ser_json_c.c)
  list(APPEND BENCH_INCLUDES ${JSONC_INCLUDE_DIRS})
  list(APPEND BENCH_LIBS ${JSONC_LIBRARIES})
  add_compile_definitions(HAS_JSON_C=1)
  message(STATUS "serializer: json-c REAL")
endif()

if(EXISTS ${TP}/mpack/src/mpack/mpack-common.c)
  file(GLOB MPACK_SRC ${TP}/mpack/src/mpack/mpack-*.c)
  list(APPEND VENDOR_SOURCES ${MPACK_SRC})
  list(APPEND SER_SOURCES src/serializers/ser_mpack.c)
  list(APPEND BENCH_INCLUDES ${TP}/mpack/src)
  # Enable MessagePack extension types (including timestamps) per ludocode/mpack#128.
  add_compile_definitions(HAS_MPACK=1 MPACK_EXTENSIONS=1)
  message(STATUS "serializer: mpack REAL")
endif()

if(EXISTS ${TP_BUILD}/msgpack-c/libmsgpack-c.a)
  list(APPEND SER_SOURCES src/serializers/ser_msgpack_c.c)
  list(APPEND BENCH_INCLUDES ${TP}/msgpack-c/include ${TP}/msgpack-c/include/msgpack ${TP_BUILD}/msgpack-c/include/msgpack ${TP_BUILD}/msgpack-c/include)
  list(APPEND BENCH_LIBS ${TP_BUILD}/msgpack-c/libmsgpack-c.a)
  add_compile_definitions(HAS_MSGPACK_C=1)
  message(STATUS "serializer: msgpack-c REAL")
endif()

if(EXISTS ${TP_BUILD}/tinycbor_pref/libtinycbor_tc.a)
  list(APPEND SER_SOURCES src/serializers/ser_tinycbor.c)
  list(APPEND BENCH_INCLUDES ${TP}/tinycbor/src)
  list(APPEND BENCH_LIBS ${TP_BUILD}/tinycbor_pref/libtinycbor_tc.a)
  add_compile_definitions(HAS_TINYCBOR=1)
  message(STATUS "serializer: tinycbor REAL (prefixed)")
endif()

if(EXISTS ${TP_BUILD}/libcbor/src/libcbor.a)
  list(APPEND SER_SOURCES
    src/serializers/ser_libcbor.c
    src/serializers/ser_libcbor_stream.c
    src/serializers/ser_libcbor_common.c)
  list(APPEND BENCH_INCLUDES ${TP}/libcbor/src ${TP_BUILD}/libcbor ${TP_BUILD}/libcbor/src)
  list(APPEND BENCH_LIBS ${TP_BUILD}/libcbor/src/libcbor.a)
  add_compile_definitions(HAS_LIBCBOR=1)
  message(STATUS "serializer: libcbor + libcbor-stream REAL")
endif()

if(EXISTS ${TP}/QCBOR/src/qcbor_encode.c)
  list(APPEND VENDOR_SOURCES
    ${TP}/QCBOR/src/UsefulBuf.c
    ${TP}/QCBOR/src/qcbor_encode.c
    ${TP}/QCBOR/src/qcbor_decode.c
    ${TP}/QCBOR/src/ieee754.c)
  list(APPEND SER_SOURCES src/serializers/ser_qcbor.c)
  list(APPEND BENCH_INCLUDES ${TP}/QCBOR/inc)
  add_compile_definitions(HAS_QCBOR=1 QCBOR_DISABLE_ENCODE_USAGE_GUARDS=1)
  message(STATUS "serializer: qcbor REAL")
endif()

list(APPEND SER_SOURCES src/serializers/ser_ubj.c)
add_compile_definitions(HAS_UBJ=1)
message(STATUS "serializer: ubj REAL (spec-min)")

if(EXISTS ${TP_BUILD}/libbson/src/libbson/libbson-static-1.0.a)
  list(APPEND SER_SOURCES src/serializers/ser_libbson.c)
  list(APPEND BENCH_INCLUDES
    ${TP}/mongo-c-driver/src/libbson/src
    ${TP_BUILD}/libbson/src/libbson/src
    ${TP_BUILD}/libbson/src/libbson)
  list(APPEND BENCH_LIBS ${TP_BUILD}/libbson/src/libbson/libbson-static-1.0.a)
  add_compile_definitions(HAS_LIBBSON=1)
  message(STATUS "serializer: libbson REAL")
endif()

if(EXISTS ${TP}/nanopb/pb_encode.c)
  list(APPEND VENDOR_SOURCES
    ${TP}/nanopb/pb_common.c
    ${TP}/nanopb/pb_encode.c
    ${TP}/nanopb/pb_decode.c)
  list(APPEND SER_SOURCES src/serializers/ser_nanopb.c)
  list(APPEND BENCH_INCLUDES ${TP}/nanopb)
  add_compile_definitions(HAS_NANOPB=1)
  message(STATUS "serializer: nanopb REAL")
endif()

if(EXISTS ${TP}/protobuf-c/protobuf-c/protobuf-c.c)
  list(APPEND VENDOR_SOURCES ${TP}/protobuf-c/protobuf-c/protobuf-c.c)
  list(APPEND SER_SOURCES src/serializers/ser_protobuf_c.c)
  list(APPEND BENCH_INCLUDES ${TP}/protobuf-c)
  add_compile_definitions(HAS_PROTOBUF_C=1)
  message(STATUS "serializer: protobuf-c REAL")
endif()

list(APPEND SER_SOURCES src/serializers/ser_upb.c)
add_compile_definitions(HAS_UPB_WIRE=1)
message(STATUS "serializer: protobuf-wire (in-tree; historical log name was upb)")

# ---- Official Google libprotobuf (reuse cpp suite sysroot or system) ----
set(PB_SYSROOT "${CMAKE_CURRENT_SOURCE_DIR}/../cpp/third_party/protobuf-sysroot")
set(PB_SYSROOT_PROTOC "${PB_SYSROOT}/usr/bin/protoc")
set(PB_SYSROOT_INC "${PB_SYSROOT}/usr/include")
set(PB_SYSROOT_LIBDIR "${PB_SYSROOT}/usr/lib/x86_64-linux-gnu")
set(PB_SYSROOT_LIB "${PB_SYSROOT_LIBDIR}/libprotobuf.a")
set(BENCH_HAS_LIBPROTOBUF 0)
if(EXISTS "${PB_SYSROOT_PROTOC}" AND EXISTS "${PB_SYSROOT_INC}/google/protobuf/message.h" AND EXISTS "${PB_SYSROOT_LIB}")
  set(BENCH_HAS_LIBPROTOBUF 1)
  set(BENCH_PROTOC "${PB_SYSROOT_PROTOC}")
  set(BENCH_PROTOBUF_INC "${PB_SYSROOT_INC}")
  set(BENCH_PROTOBUF_LIB "${PB_SYSROOT_LIB}")
  set(BENCH_PROTOBUF_LIBDIR "${PB_SYSROOT_LIBDIR}")
  message(STATUS "serializer: protobuf (Google libprotobuf) REAL via ${PB_SYSROOT}")
else()
  find_package(Protobuf QUIET)
  if(Protobuf_FOUND AND Protobuf_PROTOC_EXECUTABLE)
    set(BENCH_HAS_LIBPROTOBUF 1)
    set(BENCH_PROTOC "${Protobuf_PROTOC_EXECUTABLE}")
    set(BENCH_PROTOBUF_INC "${Protobuf_INCLUDE_DIRS}")
    set(BENCH_PROTOBUF_LIB "${Protobuf_LIBRARIES}")
    message(STATUS "serializer: protobuf (Google libprotobuf) REAL via find_package")
  else()
    message(STATUS "serializer: protobuf (Google libprotobuf) SKIPPED — run cpp/scripts/setup-protobuf-sysroot.sh")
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
    COMMENT "Generating Google libprotobuf C++ stubs (benchmark_v2.proto)"
    VERBATIM
  )
  list(APPEND SER_SOURCES src/serializers/ser_protobuf_google.cpp ${PB_GEN_CC})
  list(APPEND BENCH_INCLUDES ${PB_GEN_DIR} ${BENCH_PROTOBUF_INC})
  list(APPEND BENCH_LIBS ${BENCH_PROTOBUF_LIB} pthread stdc++)
  add_compile_definitions(HAS_LIBPROTOBUF=1)
endif()

if(EXISTS ${TP}/flatcc/src/runtime/builder.c)
  list(APPEND VENDOR_SOURCES
    ${TP}/flatcc/src/runtime/builder.c
    ${TP}/flatcc/src/runtime/emitter.c
    ${TP}/flatcc/src/runtime/refmap.c)
  list(APPEND SER_SOURCES src/serializers/ser_flatcc.c)
  list(APPEND BENCH_INCLUDES ${TP}/flatcc/include)
  add_compile_definitions(HAS_FLATCC=1)
  message(STATUS "serializer: flatcc REAL")
endif()

if(EXISTS ${TP_BUILD}/avro-c/src/libavro.a)
  list(APPEND SER_SOURCES src/serializers/ser_avro_c.c)
  list(APPEND BENCH_INCLUDES ${TP}/avro/lang/c/src ${TP_PREFIX}/include)
  list(APPEND BENCH_LIBS ${TP_BUILD}/avro-c/src/libavro.a ${TP_PREFIX}/lib/libjansson.a z)
  find_library(LZMA_LIB lzma)
  if(LZMA_LIB)
    list(APPEND BENCH_LIBS ${LZMA_LIB})
  endif()
  add_compile_definitions(HAS_AVRO_C=1)
  message(STATUS "serializer: avro-c REAL")
endif()

if(EXISTS ${TP}/gld-kiln-c/include/kiln.h AND EXISTS ${TP}/gld-kiln-c/build/libkiln.a)
  list(APPEND SER_SOURCES src/serializers/ser_kiln.c)
  list(APPEND BENCH_INCLUDES ${TP}/gld-kiln-c/include)
  list(APPEND BENCH_LIBS ${TP}/gld-kiln-c/build/libkiln.a)
  add_compile_definitions(HAS_KILN=1)
  message(STATUS "serializer: gld-kiln REAL")
endif()

set(KILN_ASM_BENCH_DIR "${CMAKE_CURRENT_SOURCE_DIR}/../build/kiln-asm")
if(EXISTS "${KILN_ASM_BENCH_DIR}/include/kiln_asm_bench.h" AND EXISTS "${KILN_ASM_BENCH_DIR}/libkiln_asm_bench.a")
  list(APPEND SER_SOURCES src/serializers/ser_kiln_asm.c)
  list(APPEND BENCH_INCLUDES "${KILN_ASM_BENCH_DIR}/include")
  list(APPEND BENCH_LIBS "${KILN_ASM_BENCH_DIR}/libkiln_asm_bench.a")
  add_compile_definitions(HAS_KILN_ASM=1)
  message(STATUS "serializer: gld-kiln-asm REAL")
endif()

if(EXISTS ${TP_BUILD}/ion-c/ionc/libionc.so AND EXISTS ${TP}/ion-c/ionc/include/ionc/ion.h)
  list(APPEND SER_SOURCES src/serializers/ser_ionc.c)
  list(APPEND BENCH_INCLUDES ${TP}/ion-c/ionc/include ${TP}/ion-c/decNumber/include)
  list(APPEND BENCH_LIBS
    ${TP_BUILD}/ion-c/ionc/libionc.so
    ${TP_BUILD}/ion-c/decNumber/libdecNumber.so)
  add_compile_definitions(HAS_IONC=1 DECNUMDIGITS=34)
  set(BENCH_HAS_IONC 1)
  message(STATUS "serializer: ion-c REAL")
endif()

if(EXISTS ${TP}/libyaml/src/api.c AND EXISTS ${TP}/libyaml/include/yaml.h)
  list(APPEND VENDOR_SOURCES
    ${TP}/libyaml/src/api.c
    ${TP}/libyaml/src/dumper.c
    ${TP}/libyaml/src/emitter.c
    ${TP}/libyaml/src/loader.c
    ${TP}/libyaml/src/parser.c
    ${TP}/libyaml/src/reader.c
    ${TP}/libyaml/src/scanner.c
    ${TP}/libyaml/src/writer.c)
  list(APPEND SER_SOURCES src/serializers/ser_yaml.c)
  list(APPEND BENCH_INCLUDES ${TP}/libyaml/include)
  add_compile_definitions(
    HAS_LIBYAML=1
    YAML_DECLARE_STATIC=1
    YAML_VERSION_MAJOR=0
    YAML_VERSION_MINOR=2
    YAML_VERSION_PATCH=5
    YAML_VERSION_STRING="0.2.5")
  message(STATUS "serializer: libyaml REAL")
endif()

if(EXISTS ${TP}/zcbor/src/zcbor_encode.c)
  list(APPEND VENDOR_SOURCES
    ${TP}/zcbor/src/zcbor_common.c
    ${TP}/zcbor/src/zcbor_encode.c
    ${TP}/zcbor/src/zcbor_decode.c)
  list(APPEND SER_SOURCES src/serializers/ser_zcbor.c)
  list(APPEND BENCH_INCLUDES ${TP}/zcbor/include)
  add_compile_definitions(HAS_ZCBOR=1)
  message(STATUS "serializer: zcbor REAL")
endif()

# Shared OBJECT libraries so vendored libraries, serializers, and harness compile once.
set(_vendor_objs "")
if(VENDOR_SOURCES)
  add_library(bench_c_vendor OBJECT ${VENDOR_SOURCES})
  target_include_directories(bench_c_vendor PRIVATE ${BENCH_INCLUDES})
  set(_vendor_objs $<TARGET_OBJECTS:bench_c_vendor>)
endif()

add_library(bench_c_serializers OBJECT ${SER_SOURCES})
target_include_directories(bench_c_serializers PRIVATE ${BENCH_INCLUDES})

add_library(bench_c_harness OBJECT ${HARNESS_SOURCES})
target_include_directories(bench_c_harness PRIVATE ${BENCH_INCLUDES})

add_executable(serializer_benchmark_c
  src/main.c
  $<TARGET_OBJECTS:bench_c_harness>
  $<TARGET_OBJECTS:bench_c_serializers>
  ${_vendor_objs})
target_include_directories(serializer_benchmark_c PRIVATE ${BENCH_INCLUDES})
target_link_libraries(serializer_benchmark_c PRIVATE ${BENCH_LIBS})

# Experiment 15. Not part of the default C bench link. Fortran calls this
# static library after copying one document across the ABI.
add_library(gld_ffi STATIC
  src/ffi_bridge.c
  $<TARGET_OBJECTS:bench_c_serializers>
  ${_vendor_objs})
target_include_directories(gld_ffi PUBLIC ${BENCH_INCLUDES})
target_link_libraries(gld_ffi PUBLIC ${BENCH_LIBS})
set_target_properties(gld_ffi PROPERTIES EXCLUDE_FROM_ALL TRUE)
add_executable(gld_ffi_probe src/ffi_probe.c)
target_link_libraries(gld_ffi_probe PRIVATE gld_ffi)
set_target_properties(gld_ffi_probe PROPERTIES EXCLUDE_FROM_ALL TRUE)

# Mapping-driven spec runner (same third-party graph as the bench).
add_executable(c_compliance
  src/compliance.c
  src/compliance_tinycbor.c
  src/compliance_libcbor.c
  src/compliance_parson.c
  src/compliance_jsonc.c
  ${_vendor_objs})
target_include_directories(c_compliance PRIVATE ${BENCH_INCLUDES} ${CMAKE_CURRENT_SOURCE_DIR}/src)
target_link_libraries(c_compliance PRIVATE ${BENCH_LIBS})

# Unit / round-trip tests (same library graph as the benchmark harness)
add_executable(c_serializer_tests
  tests/test_roundtrip.c
  $<TARGET_OBJECTS:bench_c_harness>
  $<TARGET_OBJECTS:bench_c_serializers>
  ${_vendor_objs})
target_include_directories(c_serializer_tests PRIVATE ${BENCH_INCLUDES})
target_link_libraries(c_serializer_tests PRIVATE ${BENCH_LIBS})
if(BENCH_HAS_IONC)
  set(_ionc_rpath "${TP_BUILD}/ion-c/ionc;${TP_BUILD}/ion-c/decNumber")
  set_target_properties(serializer_benchmark_c c_compliance c_serializer_tests
    PROPERTIES BUILD_RPATH "${_ionc_rpath}")
endif()
enable_testing()
add_test(NAME c_serializer_roundtrip COMMAND c_serializer_tests)
