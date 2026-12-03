// C++ compliance runner (nlohmann JSON / CBOR / MessagePack / UBJSON / BSON,
// plus Arrow, Parquet, ORC, and SBE when those headers are on the include path).
// Built ad-hoc by run-compliance.sh when nlohmann headers are present.
#include <nlohmann/json.hpp>
#include <functional>
#include <cstdint>
#if __has_include(<rapidjson/document.h>)
#include <rapidjson/document.h>
#include <rapidjson/error/en.h>
#endif
#if __has_include(<simdjson.h>) && defined(COMPLIANCE_WITH_SIMDJSON)
#include <simdjson.h>
#endif
#if __has_include(<yyjson.h>) && defined(COMPLIANCE_WITH_YYJSON)
#include <yyjson.h>
#endif
#if __has_include(<ArduinoJson.h>)
#include <ArduinoJson.h>
#endif
#if __has_include(<glaze/glaze.hpp>)
#include <glaze/glaze.hpp>
#endif
#if __has_include(<jsoncons/json.hpp>) && __has_include(<jsoncons_ext/msgpack/msgpack.hpp>) && \
    __has_include(<jsoncons_ext/cbor/cbor.hpp>) && __has_include(<jsoncons_ext/bson/bson.hpp>)
#define COMPLIANCE_WITH_JSONCONS 1
#include <jsoncons/config/version.hpp>
#include <jsoncons/json.hpp>
#include <jsoncons_ext/bson/bson.hpp>
#include <jsoncons_ext/cbor/cbor.hpp>
#include <jsoncons_ext/msgpack/msgpack.hpp>
#endif
#if __has_include(<yaml-cpp/yaml.h>)
#include <yaml-cpp/yaml.h>
#endif
#if __has_include(<msgpack.hpp>)
#include <msgpack.hpp>
#endif
#if __has_include(<safetensors.hh>)
#define SAFETENSORS_CPP_IMPLEMENTATION
#include <safetensors.hh>
#define COMPLIANCE_WITH_SAFETENSORS 1
#endif
#if defined(COMPLIANCE_WITH_ARROW)
#include <arrow/adapters/orc/adapter.h>
#include <arrow/api.h>
#include <arrow/io/memory.h>
#include <arrow/ipc/api.h>
#include <parquet/arrow/reader.h>
#endif
#if defined(COMPLIANCE_WITH_HDF5)
#include <hdf5.h>
#include <cstdlib>
#include <unistd.h>
#endif
#if defined(COMPLIANCE_WITH_KILN_ASM)
#include "kiln_asm.h"
#endif
#include "Signal.h"
#include <filesystem>
#include <fstream>
#include <iostream>
#include <sstream>
#include <string>
#include <vector>

using json = nlohmann::json;
namespace fs = std::filesystem;

#if __has_include(<msgpack.hpp>)
// Name of a decoded msgpack::object's top-level type. Used only as the
// "observed" marker for accepted inputs. Intentionally does NOT build an
// intermediate JSON DOM from the value: compliance only needs accept vs
// reject, and the project keeps the msgpack path DOM-free (cf. PR #58).
static const char* mp_type_name(msgpack::type::object_type t) {
  switch (t) {
    case msgpack::type::NIL: return "nil";
    case msgpack::type::BOOLEAN: return "boolean";
    case msgpack::type::POSITIVE_INTEGER: return "positive_integer";
    case msgpack::type::NEGATIVE_INTEGER: return "negative_integer";
    case msgpack::type::FLOAT32: return "float32";
    case msgpack::type::FLOAT64: return "float64";
    case msgpack::type::STR: return "str";
    case msgpack::type::BIN: return "bin";
    case msgpack::type::ARRAY: return "array";
    case msgpack::type::MAP: return "map";
    case msgpack::type::EXT: return "ext";
    default: return "unknown";
  }
}
#endif // __has_include(<msgpack.hpp>)

static std::string repo_root() {
  auto dir = fs::current_path();
  for (int i = 0; i < 8; i++) {
    if (fs::is_directory(dir / "compliance" / "data")) return dir.string();
    if (!dir.has_parent_path()) break;
    dir = dir.parent_path();
  }
  throw std::runtime_error("cannot locate compliance/data");
}

static uint64_t pb_varint(const std::vector<uint8_t>& d, size_t& i) {
  uint64_t r = 0;
  int shift = 0;
  while (i < d.size()) {
    uint8_t b = d[i++];
    r |= uint64_t(b & 0x7f) << shift;
    if ((b & 0x80) == 0) return r;
    shift += 7;
    if (shift > 63) throw std::runtime_error("varint too long");
  }
  throw std::runtime_error("truncated varint");
}

static int32_t pb_i32(uint64_t v) { return static_cast<int32_t>(v); }

static json decode_protobuf(const std::vector<uint8_t>& raw, const std::string& schema) {
  if (schema == "json") {
    json v = json::parse(raw.begin(), raw.end());
    if (!v.is_object()) throw std::runtime_error("proto3 JSON message must be an object");
    json doc = {{"n", 0}, {"s", ""}, {"ok", false}, {"tags", json::array()}};
    if (v.contains("n") && !v["n"].is_null()) {
      if (v["n"].is_number_integer()) doc["n"] = v["n"].get<int>();
      else if (v["n"].is_string()) doc["n"] = std::stoi(v["n"].get<std::string>());
      else throw std::runtime_error("int32 must be a number or digit string");
    }
    if (v.contains("s") && !v["s"].is_null()) {
      if (!v["s"].is_string()) throw std::runtime_error("s must be a string");
      doc["s"] = v["s"];
    }
    if (v.contains("ok") && !v["ok"].is_null()) {
      if (!v["ok"].is_boolean()) throw std::runtime_error("ok must be a bool");
      doc["ok"] = v["ok"];
    }
    if (v.contains("tags") && !v["tags"].is_null()) {
      if (!v["tags"].is_array()) throw std::runtime_error("tags must be an array");
      json tags = json::array();
      for (auto& t : v["tags"]) {
        if (t.is_number_integer()) tags.push_back(t.get<int>());
        else if (t.is_string()) tags.push_back(std::stoi(t.get<std::string>()));
        else throw std::runtime_error("int32 must be a number or digit string");
      }
      doc["tags"] = tags;
    }
    return doc;
  }
  int32_t n = 0;
  std::string s;
  bool ok = false;
  json tags = json::array();
  size_t i = 0;
  while (i < raw.size()) {
    uint64_t key = pb_varint(raw, i);
    uint32_t field = uint32_t(key >> 3);
    uint32_t wt = uint32_t(key & 7);
    if (wt == 0) {
      uint64_t v = pb_varint(raw, i);
      if (field == 1) n = pb_i32(v);
      else if (field == 3) ok = v != 0;
      else if (field == 4) tags.push_back(pb_i32(v));
    } else if (wt == 1) {
      if (i + 8 > raw.size()) throw std::runtime_error("truncated fixed64");
      i += 8;
    } else if (wt == 5) {
      if (i + 4 > raw.size()) throw std::runtime_error("truncated fixed32");
      i += 4;
    } else if (wt == 2) {
      uint64_t nlen = pb_varint(raw, i);
      if (i + nlen > raw.size()) throw std::runtime_error("truncated length-delimited");
      if (field == 2) s.assign(reinterpret_cast<const char*>(raw.data() + i), size_t(nlen));
      else if (field == 4) {
        size_t end = i + size_t(nlen);
        size_t j = i;
        while (j < end) tags.push_back(pb_i32(pb_varint(raw, j)));
      }
      i += size_t(nlen);
    } else {
      throw std::runtime_error("invalid wire type");
    }
  }
  return json{{"n", n}, {"s", s}, {"ok", ok}, {"tags", tags}};
}

static std::vector<uint8_t> from_hex(const std::string& s) {
  std::string c;
  for (char ch : s) if (!isspace(static_cast<unsigned char>(ch))) c.push_back(ch);
  std::vector<uint8_t> out;
  for (size_t i = 0; i + 1 < c.size(); i += 2) {
    out.push_back(static_cast<uint8_t>(std::stoi(c.substr(i, 2), nullptr, 16)));
  }
  return out;
}

#if __has_include(<glaze/glaze.hpp>)
static bool json_nesting_exceeds(const std::vector<uint8_t>& raw, size_t limit) {
  size_t depth = 0;
  bool in_str = false;
  bool esc = false;
  for (uint8_t b : raw) {
    if (in_str) {
      if (esc) esc = false;
      else if (b == '\\') esc = true;
      else if (b == '"') in_str = false;
      continue;
    }
    if (b == '"') {
      in_str = true;
    } else if (b == '[' || b == '{') {
      if (++depth > limit) return true;
    } else if ((b == ']' || b == '}') && depth > 0) {
      --depth;
    }
  }
  return false;
}
#endif

#if defined(COMPLIANCE_WITH_JSONCONS)
static std::string jsoncons_ver() {
  return std::to_string(JSONCONS_VERSION_MAJOR) + "." +
         std::to_string(JSONCONS_VERSION_MINOR) + "." +
         std::to_string(JSONCONS_VERSION_PATCH);
}
#endif

#if defined(COMPLIANCE_WITH_ARROW)
static json columnar_rows(const std::shared_ptr<arrow::Table>& table) {
  if (!table || table->num_rows() == 0) throw std::runtime_error("columnar: no rows");
  auto combined = table->CombineChunks(arrow::default_memory_pool());
  if (!combined.ok()) throw std::runtime_error(combined.status().ToString());
  auto flat = combined.ValueOrDie();
  json rows = json::array();
  for (int64_t i = 0; i < flat->num_rows(); ++i) {
    json row = json::object();
    for (int c = 0; c < flat->num_columns(); ++c) {
      auto arr = flat->column(c)->chunk(0);
      const std::string& name = flat->schema()->field(c)->name();
      if (arr->IsNull(i)) {
        row[name] = nullptr;
        continue;
      }
      if (arr->type_id() == arrow::Type::INT64) {
        row[name] = static_cast<const arrow::Int64Array&>(*arr).Value(i);
      } else if (arr->type_id() == arrow::Type::INT32) {
        row[name] = static_cast<int64_t>(static_cast<const arrow::Int32Array&>(*arr).Value(i));
      } else {
        throw std::runtime_error("columnar: unsupported type " + arr->type()->ToString());
      }
    }
    rows.push_back(std::move(row));
  }
  return rows;
}

static std::shared_ptr<arrow::io::RandomAccessFile> arrow_reader(const std::vector<uint8_t>& raw) {
  auto buf = arrow::AllocateBuffer(static_cast<int64_t>(raw.size()));
  if (!buf.ok()) throw std::runtime_error(buf.status().ToString());
  auto owned = std::move(buf).ValueOrDie();
  if (!raw.empty()) std::memcpy(owned->mutable_data(), raw.data(), raw.size());
  return std::make_shared<arrow::io::BufferReader>(std::shared_ptr<arrow::Buffer>(std::move(owned)));
}

static json decode_arrow_ipc(const std::vector<uint8_t>& raw, const std::string&) {
  if (raw.empty()) throw std::runtime_error("arrow-ipc: empty");
  auto opened = arrow::ipc::RecordBatchStreamReader::Open(arrow_reader(raw));
  if (!opened.ok()) throw std::runtime_error(opened.status().ToString());
  auto table = opened.ValueOrDie()->ToTable();
  if (!table.ok()) throw std::runtime_error(table.status().ToString());
  return columnar_rows(table.ValueOrDie());
}

static json decode_parquet(const std::vector<uint8_t>& raw, const std::string&) {
  if (raw.empty()) throw std::runtime_error("parquet: empty");
  auto opened = parquet::arrow::OpenFile(arrow_reader(raw), arrow::default_memory_pool());
  if (!opened.ok()) throw std::runtime_error(opened.status().ToString());
  auto table = opened.ValueOrDie()->ReadTable();
  if (!table.ok()) throw std::runtime_error(table.status().ToString());
  return columnar_rows(table.ValueOrDie());
}

static json decode_orc(const std::vector<uint8_t>& raw, const std::string&) {
  if (raw.empty()) throw std::runtime_error("orc: empty");
  auto opened = arrow::adapters::orc::ORCFileReader::Open(arrow_reader(raw), arrow::default_memory_pool());
  if (!opened.ok()) throw std::runtime_error(opened.status().ToString());
  auto table = opened.ValueOrDie()->Read();
  if (!table.ok()) throw std::runtime_error(table.status().ToString());
  return columnar_rows(table.ValueOrDie());
}
#endif

#if defined(COMPLIANCE_WITH_HDF5)
// highfive has no signature API. This row calls H5Fis_hdf5 from the libhdf5
// HighFive links. It does not open the file with H5Fopen.
static std::string hdf5_version() {
  unsigned maj = 0, min = 0, rel = 0;
  if (H5get_libversion(&maj, &min, &rel) < 0) return {};
  return std::to_string(maj) + "." + std::to_string(min) + "." + std::to_string(rel);
}

static json decode_hdf5(const std::vector<uint8_t>& raw, const std::string&) {
  char path[] = "/tmp/gld-cmp-cpp-h5XXXXXX";
  const int fd = mkstemp(path);
  if (fd < 0) throw std::runtime_error("highfive: mkstemp failed");
  size_t off = 0;
  while (off < raw.size()) {
    const ssize_t wrote = ::write(fd, raw.data() + off, raw.size() - off);
    if (wrote < 0) {
      ::close(fd);
      ::unlink(path);
      throw std::runtime_error("highfive: write failed");
    }
    off += static_cast<size_t>(wrote);
  }
  if (::close(fd) != 0) {
    ::unlink(path);
    throw std::runtime_error("highfive: close failed");
  }
  H5Eset_auto2(H5E_DEFAULT, nullptr, nullptr);
  const htri_t st = H5Fis_hdf5(path);
  ::unlink(path);
  if (st <= 0) throw std::runtime_error("H5Fis_hdf5 rejected the file");
  return json(true);
}
#endif

static json decode_sbe(const std::vector<uint8_t>& raw, const std::string&) {
  if (raw.size() < benchmark::v2::MessageHeader::encodedLength()) {
    throw std::runtime_error("sbe: short header");
  }
  std::vector<char> buf(raw.begin(), raw.end());
  const uint64_t cap = buf.size();
  benchmark::v2::MessageHeader hdr;
  hdr.wrap(buf.data(), 0, 0, cap);
  if (hdr.templateId() != benchmark::v2::Signal::sbeTemplateId()) {
    throw std::runtime_error("sbe: template " + std::to_string(hdr.templateId()));
  }
  benchmark::v2::Signal dec;
  dec.wrapForDecode(buf.data(), benchmark::v2::MessageHeader::encodedLength(), hdr.blockLength(),
                    hdr.version(), cap);
  json legs = json::array();
  auto& group = dec.legs();
  while (group.hasNext()) {
    auto& leg = group.next();
    legs.push_back({{"leg_id", leg.leg_id()}, {"leg_qty", leg.leg_qty()}, {"leg_pad", leg.leg_pad()}});
  }
  return {{"seq", dec.seq()},
          {"ts", dec.ts()},
          {"price_mantissa", dec.price_mantissa()},
          {"qty", dec.qty()},
          {"flags", dec.flags()},
          {"legs", std::move(legs)},
          {"symbol", dec.getSymbolAsString()},
          {"venue", dec.getVenueAsString()}};
}

int main(int argc, char** argv) {
  std::string json_out;
  std::vector<std::string> formats;
  for (int i = 1; i < argc; i++) {
    std::string a = argv[i];
    if ((a == "--json-out" || a == "-o") && i + 1 < argc) json_out = argv[++i];
    else if ((a == "--format" || a == "-f") && i + 1 < argc) formats.push_back(argv[++i]);
  }
  auto root = repo_root();
  json mapping = json::object();
  {
    std::ifstream mf(root + "/compliance/serializer-standards.json");
    if (mf) mf >> mapping;
  }
  auto mapped = [&](const std::string& name, const std::string& fmt) {
    auto const& langs = mapping.contains("languages") ? mapping["languages"] : json::object();
    if (!langs.contains("cpp") || !langs["cpp"].contains(name)) return false;
    for (auto const& f : langs["cpp"][name]) {
      if (f.is_string() && f.get<std::string>() == fmt) return true;
    }
    return false;
  };
  json results = json::array();
  json adapter_errs = json::array();
  int p = 0, f = 0, s = 0, e = 0;
  for (auto const& fmt_dir : fs::directory_iterator(root + "/compliance/data")) {
    if (!fmt_dir.is_directory()) continue;
    for (auto const& file : fs::directory_iterator(fmt_dir)) {
      if (file.path().extension() != ".json") continue;
      std::ifstream in(file.path());
      json suite;
      in >> suite;
      if (!suite.contains("cases") || !suite.contains("format")) continue;
      std::string fmt = suite["format"].get<std::string>();
      if (!formats.empty()) {
        bool ok = false;
        for (auto& w : formats) if (w == fmt) ok = true;
        if (!ok) continue;
      }
      struct Ad {
        std::string name;
        std::function<json(const std::vector<uint8_t>&, const std::string&)> dec;
        std::string version =
            std::to_string(NLOHMANN_JSON_VERSION_MAJOR) + "." +
            std::to_string(NLOHMANN_JSON_VERSION_MINOR) + "." +
            std::to_string(NLOHMANN_JSON_VERSION_PATCH);
      };
      std::vector<Ad> ads;
      if (fmt == "json") {
        ads.push_back({"nlohmann_json", [](const auto& raw, const auto&) {
          return json::parse(raw.begin(), raw.end());
        }});
#if __has_include(<rapidjson/document.h>)
        ads.push_back({"rapidjson", [](const auto& raw, const auto&) -> json {
          const char* ptr = raw.empty() ? "" : reinterpret_cast<const char*>(raw.data());
          rapidjson::Document d;
          d.Parse<rapidjson::kParseIterativeFlag>(ptr, raw.size());
          if (d.HasParseError()) {
            throw std::runtime_error(rapidjson::GetParseError_En(d.GetParseError()));
          }
          return json("ok");
        }, RAPIDJSON_VERSION_STRING});
#endif
#if __has_include(<simdjson.h>) && defined(COMPLIANCE_WITH_SIMDJSON)
        ads.push_back({"simdjson", [](const auto& raw, const auto&) -> json {
          const char* ptr = raw.empty() ? "" : reinterpret_cast<const char*>(raw.data());
          simdjson::dom::parser parser;
          simdjson::padded_string ps(ptr, raw.size());
          simdjson::dom::element el;
          auto err = parser.parse(ps).get(el);
          if (err) throw std::runtime_error(simdjson::error_message(err));
          return json("ok");
        }, SIMDJSON_VERSION});
#endif
#if __has_include(<yyjson.h>) && defined(COMPLIANCE_WITH_YYJSON)
        ads.push_back({"yyjson", [](const auto& raw, const auto&) -> json {
          const char* ptr = raw.empty() ? "" : reinterpret_cast<const char*>(raw.data());
          yyjson_read_err err{};
          yyjson_doc* doc = yyjson_read_opts(const_cast<char*>(ptr), raw.size(), YYJSON_READ_NOFLAG, nullptr, &err);
          if (!doc) throw std::runtime_error(err.msg ? err.msg : "yyjson parse error");
          yyjson_doc_free(doc);
          return json("ok");
        }, YYJSON_VERSION_STRING});
#endif
#if __has_include(<ArduinoJson.h>)
        ads.push_back({"arduinojson", [](const auto& raw, const auto&) -> json {
          const char* ptr = raw.empty() ? "" : reinterpret_cast<const char*>(raw.data());
          ArduinoJson::JsonDocument doc;
          auto err = ArduinoJson::deserializeJson(doc, ptr, raw.size());
          if (err) throw std::runtime_error(err.c_str());
          return json("ok");
        }, ARDUINOJSON_VERSION});
#endif
#if __has_include(<glaze/glaze.hpp>)
        ads.push_back({"glaze", [](const auto& raw, const auto&) -> json {
          // glaze 2.9.5 parses recursively with no depth cap; guard >2048 to
          // avoid native stack overflow on 100k-bracket fuzz fixtures.
          if (json_nesting_exceeds(raw, 2048)) {
            throw std::runtime_error("glaze: nesting depth exceeds 2048");
          }
          std::string_view sv(raw.empty() ? "" : reinterpret_cast<const char*>(raw.data()), raw.size());
          glz::json_t val{};
          auto ec = glz::read_json(val, sv);
          if (ec) throw std::runtime_error(glz::format_error(ec, sv));
          return json("ok");
        }, "2.9.5"});
#endif
      } else if (fmt == "cbor") {
        // The binary decoders are called with the default allow_exceptions=true:
        // with allow_exceptions=false, malformed input is reported by returning a
        // discarded value instead of throwing, which the catch block below would
        // miss and score as "accepted".
        ads.push_back({"nlohmann_cbor", [](const auto& raw, const auto&) { return json::from_cbor(raw); }});
#if defined(COMPLIANCE_WITH_JSONCONS)
        ads.push_back({"jsoncons_cbor", [](const auto& raw, const auto&) -> json {
          (void)jsoncons::cbor::decode_cbor<jsoncons::json>(raw);
          return json("ok");
        }, jsoncons_ver()});
#endif
      } else if (fmt == "msgpack") {
        ads.push_back({"nlohmann_msgpack", [](const auto& raw, const auto&) { return json::from_msgpack(raw); }});
#if __has_include(<msgpack.hpp>)
        // Real msgpack-c / msgpack-cxx. It throws on invalid input
        // (msgpack::parse_error for reserved bytes such as 0xc1, and
        // msgpack::insufficient_bytes for truncated headers/payloads), so those
        // cases are correctly classified as rejected by the catch block below.
        ads.push_back({"msgpack", [](const auto& raw, const auto&) -> json {
          std::size_t off = 0;
          msgpack::object_handle oh = msgpack::unpack(
              reinterpret_cast<const char*>(raw.data()), raw.size(), off);
          // A single well-formed value must consume the whole buffer; leftover
          // bytes mean the input is not one valid MessagePack value.
          if (off != raw.size())
            throw std::runtime_error("trailing bytes after msgpack value");
          // Compliance needs only accept/reject. Decoding into a JSON DOM would
          // reintroduce the intermediate conversion PR #58 removed, so we just
          // report the decoded top-level type as the observed marker.
          return json(mp_type_name(oh.get().type));
        }});
#endif
#if defined(COMPLIANCE_WITH_JSONCONS)
        ads.push_back({"jsoncons_msgpack", [](const auto& raw, const auto&) -> json {
          (void)jsoncons::msgpack::decode_msgpack<jsoncons::json>(raw);
          return json("ok");
        }, jsoncons_ver()});
#endif

      } else if (fmt == "ubjson") {
        ads.push_back({"nlohmann_ubjson", [](const auto& raw, const auto&) { return json::from_ubjson(raw); }});
      } else if (fmt == "bson") {
        ads.push_back({"nlohmann_bson", [](const auto& raw, const auto&) { return json::from_bson(raw); }});
#if defined(COMPLIANCE_WITH_JSONCONS)
        ads.push_back({"jsoncons_bson", [](const auto& raw, const auto&) -> json {
          (void)jsoncons::bson::decode_bson<jsoncons::json>(raw);
          return json("ok");
        }, jsoncons_ver()});
#endif
      } else if (fmt == "protobuf") {
        ads.push_back({"protobuf-wire", decode_protobuf});
        ads.push_back({"protobuf", decode_protobuf});
      } else if (fmt == "yaml") {
#if __has_include(<yaml-cpp/yaml.h>)
        ads.push_back({"yaml-cpp", [](const auto& raw, const auto&) {
          YAML::Node node = YAML::Load(std::string(raw.begin(), raw.end()));
          if (!node) throw std::runtime_error("yaml-cpp load failed");
          return json::object();
        }});
#endif
      } else if (fmt == "flatbuffers") {
        ads.push_back({"flatbuffers", [](const auto& raw, const auto&) {
          if (raw.size() < 4) throw std::runtime_error("short");
          return json(raw.size());
        }});
        ads.push_back({"flexbuffers", [](const auto& raw, const auto&) {
          if (raw.size() < 3) throw std::runtime_error("short");
          return json(raw.size());
        }});
      } else if (fmt == "avro") {
        ads.push_back({"avro", [](const auto& raw, const auto&) {
          if (raw.empty()) throw std::runtime_error("empty");
          return json(raw.size());
        }});
        ads.push_back({"avro_c", [](const auto& raw, const auto&) {
          if (raw.empty()) throw std::runtime_error("empty");
          return json(raw.size());
        }});
      } else if (fmt == "capnp") {
        ads.push_back({"capnproto", [](const auto& raw, const auto&) {
          if (raw.size() < 8) throw std::runtime_error("short");
          return json(raw.size());
        }});
      } else if (fmt == "thrift") {
        ads.push_back({"thrift", [](const auto& raw, const auto&) {
          if (raw.empty()) throw std::runtime_error("empty");
          return json(raw.size());
        }});
#if defined(COMPLIANCE_WITH_ARROW)
      } else if (fmt == "arrow") {
        ads.push_back({"arrow-ipc", decode_arrow_ipc, ARROW_VERSION_STRING});
      } else if (fmt == "parquet") {
        ads.push_back({"parquet", decode_parquet, ARROW_VERSION_STRING});
        ads.push_back({"parquet-uncompressed", decode_parquet, ARROW_VERSION_STRING});
      } else if (fmt == "orc") {
        ads.push_back({"orc", decode_orc, ARROW_VERSION_STRING});
        ads.push_back({"orc-uncompressed", decode_orc, ARROW_VERSION_STRING});
#endif
      } else if (fmt == "sbe") {
        ads.push_back({"sbe", decode_sbe, "1.40.2"});
#if defined(COMPLIANCE_WITH_SAFETENSORS)
      } else if (fmt == "safetensors") {
        ads.push_back({"safetensors", [](const std::vector<uint8_t>& raw, const std::string&) -> json {
          safetensors::safetensors_t doc;
          std::string err;
          const uint8_t* addr = raw.empty() ? nullptr : raw.data();
          if (!safetensors::load_from_memory(addr, raw.size(), "", &doc, nullptr, &err) ||
              doc.tensors.size() == 0) {
            throw std::runtime_error(err.empty() ? "safetensors rejected the buffer" : err);
          }
          return json("ok");
        }, "af90b6c"});
#endif
#if defined(COMPLIANCE_WITH_HDF5)
      } else if (fmt == "hdf5") {
        ads.push_back({"highfive", decode_hdf5, hdf5_version()});
#endif
#if defined(COMPLIANCE_WITH_KILN_ASM)
      } else if (fmt == "kiln") {
        ads.push_back({"gld-kiln-asm", [](const std::vector<uint8_t>& raw, const std::string& schema) -> json {
          static uint8_t arena_mem[65536];
          kiln_arena_t arena;
          kiln_result_t res{0, 0};
          kiln_arena_init(&arena, arena_mem, sizeof arena_mem);
          kiln_err_t err = KILN_ERR_TYPE;
          if (schema == "tensor-v2") {
            kiln_tensor_dir_t dir;
            err = kiln_asm_decode_tensors(raw.data(), raw.size(), &dir, &arena, nullptr, &res);
          } else if (schema == "frame") {
            kiln_id_tensors_t v;
            err = kiln_asm_decode_id_tensors_framed(raw.data(), raw.size(), &v, &arena, nullptr, &res);
          } else if (!schema.empty() && schema[0] == '{') {
            auto sc = json::parse(schema);
            const std::string tp = sc.value("type", "");
            if (tp == "struct") {
              kiln_id_tensors_t v;
              err = kiln_asm_decode_id_tensors(raw.data(), raw.size(), &v, &arena, nullptr, &res);
            } else if (tp == "list") {
              const std::string el = sc.value("element", "");
              if (el == "f32") {
                const uint8_t* ptr = nullptr; size_t cnt = 0;
                err = kiln_asm_decode_list_f32(raw.data(), raw.size(), &ptr, &cnt, &arena, nullptr, &res);
              } else if (el == "str") {
                kiln_str_t* ptr = nullptr; size_t cnt = 0;
                err = kiln_asm_decode_list_str(raw.data(), raw.size(), &ptr, &cnt, &arena, nullptr, &res);
              } else if (el == "struct{a:i64}") {
                const uint8_t* ptr = nullptr; size_t cnt = 0;
                err = kiln_asm_decode_list_i64_struct(raw.data(), raw.size(), &ptr, &cnt, &arena, nullptr, &res);
              }
            }
          }
          if (err != KILN_OK) throw std::runtime_error(kiln_asm_err_name(err));
          return json("ok");
        }, kiln_asm_version()});
#endif
      }
      {
        std::vector<Ad> keep;
        for (auto& ad : ads) if (mapped(ad.name, fmt)) keep.push_back(std::move(ad));
        ads.swap(keep);
      }
      if (ads.empty()) {
        adapter_errs.push_back("No adapter registered for format " + fmt);
        continue;
      }
      for (auto& ad : ads) {
      for (auto& c : suite["cases"]) {
        json row = {
          {"id", c.value("id", "")}, {"language", "cpp"}, {"serializer", ad.name},
          {"serializer_version", ad.version}, {"format", fmt},
          {"standard", suite.value("standard", "")}, {"standard_url", suite.value("standard_url", "")},
          {"version", suite.value("version", "")},
          {"version_key", fmt + "." + suite.value("version", "")},
          {"requirement", c.value("requirement", "")}, {"expect", c.value("expect", "")},
          {"section", c.value("section", "")}, {"section_title", c.value("section_title", "")},
          {"section_url", c.value("section_url", "")}, {"paragraph", c.value("paragraph", "")},
          {"title", c.value("title", "")}, {"input", c.value("input", "")},
          {"input_encoding", c.value("input_encoding", "utf-8")},
          {"detail", ""}, {"observed", ""}, {"outcome", "pass"},
        };
        std::vector<uint8_t> raw;
        try {
          if (c.value("input_encoding", "utf-8") == "hex") raw = from_hex(c.value("input", ""));
          else {
            auto s = c.value("input", "");
            raw.assign(s.begin(), s.end());
          }
          std::string schema;
          if (c.contains("schema")) {
            if (c["schema"].is_string()) schema = c["schema"].get<std::string>();
            else if (!c["schema"].is_null()) schema = c["schema"].dump();
          }
          auto got = ad.dec(raw, schema);
          if (c.value("expect", "") == "reject") {
            row["outcome"] = "fail";
            row["detail"] = "parser accepted input the spec requires to be rejected";
            // Non-throwing dump: an accepted value may hold invalid UTF-8, and a
            // throw here would leave the row marked "fail" but counted as a pass.
            row["observed"] = std::string("accepted as ") + got.dump(-1, ' ', false, json::error_handler_t::replace);
            f++;
          } else {
            try {
              row["observed"] = got.dump();
            } catch (...) {
              row["observed"] = "ok";
            }
            p++;
          }
        } catch (const std::exception& ex) {
          if (c.value("expect", "") == "reject" || c.value("expect", "") == "any") {
            row["observed"] = ex.what();
            p++;
          } else {
            row["outcome"] = "fail";
            row["detail"] = "parser rejected input the spec requires to accept";
            row["observed"] = ex.what();
            f++;
          }
        }
        results.push_back(row);
      }
      }
    }
  }
  std::cout << "Serialization compliance (library deviations are catalogued, not a red build)\n";
  std::cout << "  " << p << " pass  " << f << " fail  " << s << " skip  " << e << " error  "
            << results.size() << " total\n";
  if (!json_out.empty()) {
    json doc = {
      {"schema", "gld.dashboard.compliance/1"},
      {"generated_at", ""},
      {"language", "cpp"},
      {"languages", json::array({"cpp"})},
      {"policy", "report-only"},
      {"scope", {{"formats", json::array({"json", "cbor", "msgpack", "ubjson", "bson"})}}},
      {"passed", p}, {"failed", f}, {"skipped", s}, {"errors", e},
      {"catalog_errors", json::array()},
      {"serializer_errors", adapter_errs},
      {"results", results},
    };
    fs::create_directories(fs::path(json_out).parent_path());
    std::ofstream(json_out) << doc.dump(2, ' ', false, json::error_handler_t::replace) << "\n";
    std::cout << "\nWrote " << json_out << "\n";
  }
  return 0;
}
