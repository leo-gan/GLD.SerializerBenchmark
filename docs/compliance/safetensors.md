# Safetensors

Safetensors is a file of named tensors. The bytes are a little-endian header
length, a JSON object, and the tensor data. The format is specified in the
[safetensors README](https://github.com/huggingface/safetensors#format).

The cases under `compliance/data/safetensors/` are original. One case is a
one-element float32 tensor written by `safetensors.numpy.save`. The other is
four zero bytes, which is shorter than the header length. Python calls
`safetensors.deserialize`. Rust calls `SafeTensors::deserialize`. JavaScript
calls `tensorfile` `read`. C++ calls `load_from_memory`.

The benchmark times the same library on the tensor data set. That measurement
is not this corpus.
