// Header-only safetensors reader and writer (syoyo/safetensors-cpp).
// save_to_memory writes the bytes. Reads use mmap_from_memory, which parses
// the header and borrows the payload. tensor copies those bytes out once.
// tensor_view keeps the borrow. request is not a tensor document.

#define SAFETENSORS_CPP_IMPLEMENTATION
#include "safetensors.hh"

#include "bench/serializer.hpp"

#include <bit>
#include <cstdint>
#include <cstring>
#include <memory>
#include <stdexcept>
#include <string>
#include <variant>

namespace bench {
namespace {

constexpr const char* kVersion = "af90b6c";

void append_f32(std::vector<uint8_t>& out, const std::vector<float>& values) {
  for (float value : values) {
    uint32_t bits = 0;
    std::memcpy(&bits, &value, sizeof(bits));
    const uint8_t bytes[4] = {
        static_cast<uint8_t>(bits),
        static_cast<uint8_t>(bits >> 8),
        static_cast<uint8_t>(bits >> 16),
        static_cast<uint8_t>(bits >> 24),
    };
    out.insert(out.end(), bytes, bytes + 4);
  }
}

void append_i64(std::vector<uint8_t>& out, const std::vector<int64_t>& values) {
  for (int64_t value : values) {
    const auto bits = static_cast<uint64_t>(value);
    uint8_t bytes[8];
    for (int i = 0; i < 8; ++i) bytes[i] = static_cast<uint8_t>(bits >> (8 * i));
    out.insert(out.end(), bytes, bytes + 8);
  }
}

// One copy into an owned vector. resize() would zero the buffer first.
template <typename T>
std::vector<T> copy_le(const uint8_t* data, size_t nbytes, const char* what) {
  static_assert(std::endian::native == std::endian::little, "safetensors file is little-endian");
  if (nbytes % sizeof(T) != 0) throw std::runtime_error(std::string("safetensors ") + what + " width");
  const size_t n = nbytes / sizeof(T);
  std::vector<T> out;
  if (n == 0) return out;
  if ((reinterpret_cast<uintptr_t>(data) % alignof(T)) != 0) {
    out.resize(n);
    std::memcpy(out.data(), data, nbytes);
    return out;
  }
  out.reserve(n);
  const T* first = reinterpret_cast<const T*>(data);
  out.insert(out.end(), first, first + n);
  return out;
}

std::vector<float> read_f32(const uint8_t* data, size_t nbytes) {
  return copy_le<float>(data, nbytes, "f32");
}

std::vector<int64_t> read_i64(const uint8_t* data, size_t nbytes) {
  return copy_le<int64_t>(data, nbytes, "i64");
}

void add_tensor(safetensors::safetensors_t& doc, const std::string& key, safetensors::dtype dtype,
                const std::vector<size_t>& shape, const std::vector<uint8_t>& bytes) {
  const size_t pad = (8 - (doc.storage.size() % 8)) % 8;
  doc.storage.insert(doc.storage.end(), pad, 0);
  const size_t start = doc.storage.size();
  doc.storage.insert(doc.storage.end(), bytes.begin(), bytes.end());
  safetensors::tensor_t tensor;
  tensor.dtype = dtype;
  tensor.shape = shape;
  tensor.data_offsets = {start, start + bytes.size()};
  doc.tensors.insert(key, std::move(tensor));
}

safetensors::tensor_t must_tensor(const safetensors::safetensors_t& doc, const std::string& key) {
  safetensors::tensor_t tensor;
  if (!doc.tensors.at(key, &tensor)) throw std::runtime_error("safetensors missing " + key);
  return tensor;
}

const uint8_t* payload_base(const safetensors::safetensors_t& doc) {
  if (doc.mmaped) return doc.databuffer_addr;
  return doc.storage.data();
}

const uint8_t* tensor_bytes(const safetensors::safetensors_t& doc, const safetensors::tensor_t& tensor) {
  return payload_base(doc) + tensor.data_offsets[0];
}

size_t tensor_nbytes(const safetensors::tensor_t& tensor) {
  return tensor.data_offsets[1] - tensor.data_offsets[0];
}

safetensors::safetensors_t from_matrix(const TensorMatrix& matrix) {
  safetensors::safetensors_t doc;
  std::vector<uint8_t> bytes;
  append_f32(bytes, matrix.values);
  add_tensor(doc, "values", safetensors::kFLOAT32,
             {static_cast<size_t>(matrix.rows), static_cast<size_t>(matrix.cols)}, bytes);
  return doc;
}

safetensors::safetensors_t from_prompt(const Prompt& prompt) {
  safetensors::safetensors_t doc;
  const std::vector<size_t> shape = {static_cast<size_t>(prompt.batch), static_cast<size_t>(prompt.seq)};
  std::vector<uint8_t> ids;
  std::vector<uint8_t> mask;
  std::vector<uint8_t> pos;
  append_i64(ids, prompt.input_ids);
  append_i64(mask, prompt.attention_mask);
  append_i64(pos, prompt.position_ids);
  add_tensor(doc, "input_ids", safetensors::kINT64, shape, ids);
  add_tensor(doc, "attention_mask", safetensors::kINT64, shape, mask);
  add_tensor(doc, "position_ids", safetensors::kINT64, shape, pos);
  return doc;
}

safetensors::safetensors_t from_shard(const Shard& shard) {
  safetensors::safetensors_t doc;
  std::vector<uint8_t> tok;
  std::vector<uint8_t> attn;
  std::vector<uint8_t> ffn;
  std::vector<uint8_t> norm;
  append_f32(tok, shard.tok_emb);
  append_f32(attn, shard.attn);
  append_f32(ffn, shard.ffn_weight);
  append_f32(norm, shard.norm);
  add_tensor(doc, "tok_emb", safetensors::kFLOAT32,
             {static_cast<size_t>(shard.vocab), static_cast<size_t>(shard.hidden)}, tok);
  add_tensor(doc, "attn", safetensors::kFLOAT32,
             {static_cast<size_t>(shard.hidden), static_cast<size_t>(shard.hidden)}, attn);
  add_tensor(doc, "ffn", safetensors::kFLOAT32,
             {static_cast<size_t>(shard.ffn), static_cast<size_t>(shard.hidden)}, ffn);
  add_tensor(doc, "norm", safetensors::kFLOAT32, {static_cast<size_t>(shard.hidden)}, norm);
  return doc;
}

TensorMatrix read_matrix(const safetensors::safetensors_t& doc) {
  const auto tensor = must_tensor(doc, "values");
  if (tensor.shape.size() != 2) throw std::runtime_error("safetensors tensor rank");
  TensorMatrix out;
  out.rows = static_cast<int32_t>(tensor.shape[0]);
  out.cols = static_cast<int32_t>(tensor.shape[1]);
  out.values = read_f32(tensor_bytes(doc, tensor), tensor_nbytes(tensor));
  return out;
}

Prompt read_prompt(const safetensors::safetensors_t& doc) {
  const auto ids = must_tensor(doc, "input_ids");
  const auto mask = must_tensor(doc, "attention_mask");
  const auto pos = must_tensor(doc, "position_ids");
  if (ids.shape.size() != 2) throw std::runtime_error("safetensors prompt rank");
  Prompt out;
  out.batch = static_cast<int32_t>(ids.shape[0]);
  out.seq = static_cast<int32_t>(ids.shape[1]);
  out.input_ids = read_i64(tensor_bytes(doc, ids), tensor_nbytes(ids));
  out.attention_mask = read_i64(tensor_bytes(doc, mask), tensor_nbytes(mask));
  out.position_ids = read_i64(tensor_bytes(doc, pos), tensor_nbytes(pos));
  return out;
}

Shard read_shard(const safetensors::safetensors_t& doc) {
  const auto tok = must_tensor(doc, "tok_emb");
  const auto attn = must_tensor(doc, "attn");
  const auto ffn = must_tensor(doc, "ffn");
  const auto norm = must_tensor(doc, "norm");
  if (tok.shape.size() != 2 || ffn.shape.size() != 2) throw std::runtime_error("safetensors shard rank");
  Shard out;
  out.vocab = static_cast<int32_t>(tok.shape[0]);
  out.hidden = static_cast<int32_t>(tok.shape[1]);
  out.ffn = static_cast<int32_t>(ffn.shape[0]);
  out.tok_emb = read_f32(tensor_bytes(doc, tok), tensor_nbytes(tok));
  out.attn = read_f32(tensor_bytes(doc, attn), tensor_nbytes(attn));
  out.ffn_weight = read_f32(tensor_bytes(doc, ffn), tensor_nbytes(ffn));
  out.norm = read_f32(tensor_bytes(doc, norm), tensor_nbytes(norm));
  return out;
}

class SafetensorsSerializer : public ISerializer {
 public:
  const char* name() const override { return "safetensors"; }
  const char* version() const override { return kVersion; }
  const char* stream_mode() const override { return "adapted"; }
  const char* native_kind() const override { return "archive"; }
  bool supports(const std::string& type_id) const override {
    return type_id == "tensor" || type_id == "tensor_view" || type_id == "prompt" || type_id == "shard";
  }

  void prepare(const Fixture& fx) override {
    type_id_ = fx.type_id;
    if (const auto* matrix = std::get_if<TensorMatrix>(&fx.value)) {
      prepared_ = from_matrix(*matrix);
      return;
    }
    if (const auto* prompt = std::get_if<Prompt>(&fx.value)) {
      prepared_ = from_prompt(*prompt);
      return;
    }
    if (const auto* shard = std::get_if<Shard>(&fx.value)) {
      prepared_ = from_shard(*shard);
      return;
    }
    throw std::runtime_error("safetensors prepare: " + fx.type_id);
  }

  std::vector<uint8_t> serialize_bytes(const Fixture&) override {
    std::vector<uint8_t> out;
    std::string err;
    if (!safetensors::save_to_memory(prepared_, &out, nullptr, &err)) {
      throw std::runtime_error("safetensors save: " + err);
    }
    return out;
  }

  Value deserialize_bytes(const std::vector<uint8_t>& data) override {
    std::string err;
    safetensors::safetensors_t doc;
    // mmap parses the header and borrows the payload. load_from_memory also
    // zero-fills a second copy of the whole file before the owned matrix exists.
    if (!safetensors::mmap_from_memory(data.data(), data.size(), "", &doc, nullptr, &err)) {
      throw std::runtime_error("safetensors load: " + err);
    }
    if (type_id_ == "tensor_view") {
      const auto tensor = must_tensor(doc, "values");
      if (tensor.shape.size() != 2) throw std::runtime_error("safetensors tensor_view rank");
      const uint8_t* bytes = tensor_bytes(doc, tensor);
      const size_t nbytes = tensor_nbytes(tensor);
      if (bytes < data.data() || bytes + nbytes > data.data() + data.size()) {
        throw std::runtime_error("safetensors tensor_view copied the matrix");
      }
      TensorView out;
      out.rows = static_cast<int32_t>(tensor.shape[0]);
      out.cols = static_cast<int32_t>(tensor.shape[1]);
      out.values = std::span<const uint8_t>(bytes, nbytes);
      return out;
    }
    if (type_id_ == "tensor") return read_matrix(doc);
    if (type_id_ == "prompt") return read_prompt(doc);
    if (type_id_ == "shard") return read_shard(doc);
    throw std::runtime_error("safetensors prepare was not called");
  }

 private:
  std::string type_id_;
  safetensors::safetensors_t prepared_;
};

}  // namespace

SerializerPtr make_safetensors() { return std::make_unique<SafetensorsSerializer>(); }

}  // namespace bench
