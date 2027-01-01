# Rattle: tensor vs. tensor_view

Both cells encode the same float32 matrix: row count, column count, a list count, then the little-endian bits. The default shape is 1024 by 1024, so the buffer is 4,194,316 bytes. The difference is the decode.

## What is timed

`tensor` calls `Reader.f32_vec`. That allocates a `Vec<f32>` and copies the body. The copy is inside `TimeDeser`.

`tensor_view` calls `Reader.raw` for the same byte length and keeps the pointer into the encoded buffer. The fidelity check compares those bytes to the expected bits after the clock stops. The matrix is not copied during decode.

Encode is the same function for both cells. `TimeSer` should sit in the same band. `TimeDeser` is the comparison.

## Why the bytes match

The writer does not look at the cell name. It writes `rows`, `cols`, the count, and `write_f32s`. A borrowed read is a decode policy, not a second wire format.

## What this does not show

Rattle has no gzip or zstd in the pinned standard library, so the compression columns are empty. The byte length above is the Kiln buffer, not a compressed size.
