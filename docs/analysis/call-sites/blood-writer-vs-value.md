# Blood: Writer vs. Value

Both paths can encode a `document` at $n = 1$ in bytes mode. Only the `Writer` path is on the clock. The `Value` tree is the library's dynamic API, and this row does not time it.

## What is timed

`gld-kiln` clears one `kiln.Writer`, then writes the document fields in order: id, status, region, version, the item count, and each item's sku, qty, and price. Strings use `write_str`. Integers use `write_i32` and `write_i64`. Decode builds a `Cursor` on that buffer and reads the same fields. The fidelity check runs after `elapsed_ns` returns.

A `Value.Structure` would allocate one node per field and then walk that tree. That walk is a second encode of the same bytes. It is not inside `TimeSer` or `TimeDeser`.

## Why the sizes match

Kiln does not write field names. Two encoders that emit the same field order and the same little-endian scalars produce the same buffer. The registered row is the direct writer. The dynamic tree is a convenience API for schema-driven values, not the throughput path.

## What this does not show

Blood's public cursor returns an owned list for `f32` and `f64`. `tensor` and `tensor_view` therefore both copy the matrix. A borrowed tensor read is the Rattle row, not this one.
