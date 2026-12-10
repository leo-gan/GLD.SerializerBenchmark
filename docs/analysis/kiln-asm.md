# Kiln in assembly

Can one implementation of a wire format, written once in x86-64 Assembly, serve as the serializer inside many languages? This page is a study of that question: what the idea means, when it is feasible, when the resulting row is useful, and what you give up to get it.

The numbers below are the published Dashboard rows for [`gld-kiln-asm` 0.2.0](https://github.com/leo-gan/gld-kiln-asm). Each table sets that row beside the fastest other serializer in the same language, on the same data type and the same batch size. A second look holds the wire format fixed and compares the Assembly row with [`gld-kiln`](https://leo-gan.github.io/gld-kiln/spec/), the language port of the same standard.

## The idea

[Kiln](https://leo-gan.github.io/gld-kiln/spec/) is a positional little-endian format. The schema stays in the program. The bytes do not repeat field names, so a short record stays short, and a reader in another language needs that same schema.

There are two ways to put that format in a language.

- A **language port** (`gld-kiln`) is the codec written in that language, or a benchmark adapter that writes the same bytes.
- A **shared codec** (`gld-kiln-asm`) is the codec written once, in Assembly, and entered from each language through a **bridge**: the language's way of calling native code.

The shared library is `libkiln_asm_bench`. One build serves every language that can call it. The benchmark runner still does what it does for every other serializer. `prepare` builds the language values and stays outside the timer. `serialize` and `deserialize` are inside the timer. Fidelity runs after the timer and is 1.0 on every cell in these tables.

That split is the whole experiment. The codec can be very small. The bridge is a separate cost, and it is different in every language.

On this same CPU model, with one core pinned and no language runtime in the process, the Assembly library encodes a 44-byte message in 2.7 ns. That figure belongs to the library's own write-up. Here, one `message` is 47 to 60 bytes, and the timer includes the bridge. Zig finishes that call in 53 ns. JavaScript finishes it in 7.88 µs. The extra time is the door: arguments, the native call, and the language values on the way out. The 2.7 ns figure is the room with that door taken off.

## Is it feasible?

Feasible, here, means three things at once.

1. The language can call a native library.
2. The shared library passes the Kiln wire version 2 cases: 46 of 46, in every language that has the row.
3. The timed path round-trips the benchmark data types at fidelity 1.0, including a borrowed matrix where the data set asks for one.

Thirteen languages meet that bar. The bridge is not the same object in each of them.

| Call style | Languages | How the runner enters the codec |
|---|---|---|
| Direct C call | C, C++, Rust, Swift, Zig | Static link of `libkiln_asm_bench.a` |
| Fortran binding | Fortran | `ISO_C_BINDING` into that same library |
| Dynamic load | Mojo | Opens `libkiln_asm_bench.so` |
| Managed call | C# | `LibraryImport`, with the GC transition suppressed |
| JNI | Java, Kotlin | Shared `libkiln_asm_jni.so` |
| Language extension | Python, JavaScript | A CPython C extension, or a Node N-API addon |
| cgo | Go | Flat pointers into the static library |

PHP is the feasibility counterexample. The PHP build used by this repository cannot load a native library and has no FFI extension, so there is no `gld-kiln-asm` row. A shared Assembly codec stops at the first language that cannot open the door.

Coverage follows the data sets that language already measures, plus the Assembly row:

- Suite records (`message`, `document`, `telemetry`, `strings`, `event`) are published for twelve languages. Mojo's suite log exists, at fidelity 1.0, and is not in the published snapshot.
- Columnar types are measured for C, C++, C#, Go, Java, JavaScript, Kotlin, Mojo, Python, and Rust.
- Array types (`grid`, `grid_window`) are measured for C, C++, C#, Fortran, JavaScript, Mojo, Python, and Rust.
- Tensor types are measured for C, C++, C#, Go, Java, JavaScript, Mojo, Python, Rust, Swift, and Zig.

Kotlin has no tensor data set in this suite, and Fortran has no tensor data set. Fortran and Kotlin also have no `gld-kiln` language port, so the Assembly row is the only Kiln row there.

Two measured runs are not in the published snapshot this page uses. Mojo has no published suite rows for `gld-kiln-asm`. Python's published tensor rows are `tensor_view` and `request` only. The logs for the missing cells have fidelity 1.0 and 100 repetitions. The tables omit them, because a study number should be a number a reader can find on the Dashboard.

C measures columnar types, and no other C serializer does. Those ten cells have a time and a size, and they have no peer, so they have no rank.

## Four ideas to keep

**The codec and the call are different costs.** A few nanoseconds of Assembly disappear once the language has to pass pointers, cross a runtime, and build values on the way out. A short record measures the door. A large payload, or a read that only points at bytes, measures the codec.

**"Fastest in the language" and "faster Kiln" are different questions.** The fastest peer may be a private positional codec, a schema format, or JSON. That comparison answers which published row is fastest for this job, in this language. Comparing with `gld-kiln` holds the standard fixed and answers whether the shared library beat the language port. Both belong in a study. They are not interchangeable.

**A borrowed read is a pointer. A write is still a copy.** On `tensor_view`, deserialize must return a view of the encoded matrix and must not copy the 4 MiB payload. The read column is that view. The write column still places the matrix into the buffer. A fast read can sit next to a slow write, and the combined time follows the write.

**One shared codec is one instruction set, and one place for a bug.** The library is Linux x86-64 Assembly. An ARM host cannot use this row. A mistake in the codec is a mistake in every language that links it. A mistake in a bridge stays in that language. The [timing contract](TIMING_HONESTY.md) is unchanged: the bridge work that a real caller pays stays inside the timer.

## How to read the tables

Every figure is an L1 result: one published session on one host, an Intel Core i7-12800H (20 logical cores, Linux, `powersave` governor), seed 42, 100 repetitions, warmup dropped, outlier policy `iqr_1.5`. The rule for what this evidence can support is in [Claims and replication](CLAIMS_AND_REPLICATION.md).

Write and read are separate medians. **Ratio** is the Assembly row's median combined time divided by the peer's median combined time. It is not the sum of the write column and the read column. A ratio below 1.00 means the Assembly row is faster on that cell. A ratio near 1.00, on one session, is too close to treat as a decision. A ratio of about two or more is the kind of gap this evidence can carry.

The peer rows are the other serializers already published for that language. They were measured on this machine model in their own sessions. Absolute times from two languages mix two runtimes, so use them as orientation. Ranks stay inside one language.

Bytes are the median encoded size. On the five suite types, `gld-kiln-asm` and `gld-kiln` publish the same size, so that pair is two implementations of one record layout. On tensor types the Assembly row writes a [KLNT](https://leo-gan.github.io/gld-kiln/spec/) version-2 directory: a 64-byte header plus 128 bytes for each tensor, with the payload on a 64-byte boundary. One 1024×1024 `float32` matrix is 4,194,304 payload bytes. The directory makes 4,194,496. The language-port row publishes 4,194,316. Both round-trip the same matrix at fidelity 1.0. The extra Assembly bytes are framing.

Open a live slice from any language name below. The query is `data=message@n=1` or `data=tensor_view@n=1`, with `mode=bytes`.

## One short record

`message` at $N = 1$ is one small mixed record. This is the door test. The fastest peer is often a positional codec written in that language. JSON wins this cell only in JavaScript, and it wins on time while using 168 bytes against 57.

| Language | Assembly write | read | bytes | Fastest peer | write | read | bytes | ÷ peer | ÷ `gld-kiln` |
|---|---:|---:|---:|---|---:|---:|---:|---:|---:|
| [C](../dashboard/index.html?lang=c&data=message@n=1&mode=bytes) | 118 ns | 128 ns | 58 | `custom-binary` | 85 ns | 96 ns | 55 | 1.34× | 0.97× |
| [C++](../dashboard/index.html?lang=cpp&data=message@n=1&mode=bytes) | 305 ns | 337 ns | 57 | `gld-kiln` | 291 ns | 324 ns | 57 | 1.04× | 1.04× |
| [C#](../dashboard/index.html?lang=csharp&data=message@n=1&mode=bytes) | 3.05 µs | 1.86 µs | 57 | `BinaryPack` | 2.59 µs | 1.09 µs | 58 | 1.30× | 1.08× |
| [Fortran](../dashboard/index.html?lang=fortran&data=message@n=1&mode=bytes) | 185 ns | 650 ns | 47 | `custom-binary` | 117 ns | 861 ns | 44 | 0.85× | — |
| [Go](../dashboard/index.html?lang=go&data=message@n=1&mode=bytes) | 672 ns | 588 ns | 57 | `gld-kiln` | 287 ns | 350 ns | 57 | 2.04× | 2.04× |
| [Java](../dashboard/index.html?lang=java&data=message@n=1&mode=bytes) | 5.16 µs | 3.08 µs | 57 | `gld-kiln` | 7.88 µs | 9.29 µs | 57 | 0.45× | 0.45× |
| [JavaScript](../dashboard/index.html?lang=javascript&data=message@n=1&mode=bytes) | 7.88 µs | 5.69 µs | 57 | `JSON.stringify` | 3.56 µs | 3.4 µs | 168 | 2.01× | 1.82× |
| [Kotlin](../dashboard/index.html?lang=kotlin&data=message@n=1&mode=bytes) | 5.42 µs | 3.66 µs | 57 | `thrift` | 17.6 µs | 14.1 µs | 51 | 0.28× | — |
| [Python](../dashboard/index.html?lang=python&data=message@n=1&mode=bytes) | 1.71 µs | 1.56 µs | 57 | `msgspec-msgpack` | 1.07 µs | 1.13 µs | 52 | 1.48× | 0.55× |
| [Rust](../dashboard/index.html?lang=rust&data=message@n=1&mode=bytes) | 203 ns | 307 ns | 60 | `speedy` | 111 ns | 169 ns | 60 | 1.77× | 1.21× |
| [Swift](../dashboard/index.html?lang=swift&data=message@n=1&mode=bytes) | 1.78 µs | 669 ns | 57 | `gld-kiln` | 1.43 µs | 585 ns | 57 | 1.21× | 1.21× |
| [Zig](../dashboard/index.html?lang=zig&data=message@n=1&mode=bytes) | 53 ns | 116 ns | 57 | `comptime-bin` | 52.5 ns | 97 ns | 57 | 1.13× | 0.85× |

Mojo has no published suite row, so it is absent here.

Read down the last two columns and the languages separate into three groups.

- **The bridge is the result.** Go's cgo call makes the Assembly row 2.04× the Go Kiln port, on identical 57-byte records. JavaScript's addon is 1.82× its own Kiln port and 2.01× `JSON.stringify`. Rust's `speedy`, a compile-time codec in Rust, is 1.77× faster than the static Assembly call. On a record this small, a good in-language codec spends less than a trip out of the language.
- **The shared library matches the port.** C, C++, C#, and Swift land between 0.97× and 1.21× their own `gld-kiln`. Zig is 0.85× its port and 1.13× `comptime-bin`, which is the same size. Those gaps are inside one session. Treat them as a tie between two serious positional codecs, and then choose on bytes, on the bridge you are willing to ship, and on who maintains the codec.
- **The shared library is the useful Kiln.** Java's Assembly row is 0.45× the Java port, at the same 57 bytes. Python's row is 0.55× the Python port, and still 1.48× `msgspec-msgpack`, so it improves Kiln without becoming the fastest Python serializer. Fortran (0.85× `custom-binary`) and Kotlin (0.28× `thrift`, 57 bytes against 51) have no language port. For them the Assembly row is how Kiln shows up at all.

JavaScript is the clean size-versus-time lesson. `JSON.stringify` is faster on this cell and about three times larger. If a person must read the bytes, or the payload is allowed to be 168 bytes, JSON is the reasonable row. If the budget is the 57-byte record, the Assembly row is the smaller one and the slower one.

## A hundred of those records

$N = 100$ puts one hundred messages in one timed call. The per-call cost is paid once, and the codec does a hundred times as much work. Ratios move, and they do not all move the same way.

| Language | Assembly write | read | bytes | Fastest peer | write | read | bytes | ÷ peer | ÷ `gld-kiln` |
|---|---:|---:|---:|---|---:|---:|---:|---:|---:|
| [C](../dashboard/index.html?lang=c&data=message@n=100&mode=bytes) | 2.12 µs | 25 µs | 5,243 | `gld-kiln` | 2.56 µs | 25.2 µs | 5,243 | 0.98× | 0.98× |
| [C++](../dashboard/index.html?lang=cpp&data=message@n=100&mode=bytes) | 3.55 µs | 7.62 µs | 5,358 | `capnproto` | 2.03 µs | 2.25 µs | 7,600 | 2.60× | 1.07× |
| [C#](../dashboard/index.html?lang=csharp&data=message@n=100&mode=bytes) | 28.4 µs | 23.9 µs | 5,358 | `GroBuf` | 13.9 µs | 19.5 µs | 15,030 | 1.52× | 1.02× |
| [Fortran](../dashboard/index.html?lang=fortran&data=message@n=100&mode=bytes) | 3.36 µs | 31 µs | 5,256 | `custom-binary` | 4.88 µs | 60.3 µs | 4,956 | 0.52× | — |
| [Go](../dashboard/index.html?lang=go&data=message@n=100&mode=bytes) | 7.85 µs | 8.79 µs | 5,358 | `gld-kiln` | 4.71 µs | 5.8 µs | 5,358 | 1.63× | 1.63× |
| [Java](../dashboard/index.html?lang=java&data=message@n=100&mode=bytes) | 32.2 µs | 25.6 µs | 5,358 | `gld-kiln` | 25.3 µs | 46.5 µs | 5,358 | 0.78× | 0.78× |
| [JavaScript](../dashboard/index.html?lang=javascript&data=message@n=100&mode=bytes) | 60.5 µs | 110 µs | 5,358 | `gld-kiln` | 13.6 µs | 17.7 µs | 5,358 | 5.41× | 5.41× |
| [Kotlin](../dashboard/index.html?lang=kotlin&data=message@n=100&mode=bytes) | 19.5 µs | 15.4 µs | 5,358 | `thrift` | 57.2 µs | 27.3 µs | 4,752 | 0.40× | — |
| [Python](../dashboard/index.html?lang=python&data=message@n=100&mode=bytes) | 17.6 µs | 21.6 µs | 5,358 | `msgspec-msgpack` | 12.8 µs | 19 µs | 4,831 | 1.24× | 0.37× |
| [Rust](../dashboard/index.html?lang=rust&data=message@n=100&mode=bytes) | 2.41 µs | 10.6 µs | 5,398 | `gld-kiln` | 1.88 µs | 4.94 µs | 5,398 | 1.89× | 1.89× |
| [Swift](../dashboard/index.html?lang=swift&data=message@n=100&mode=bytes) | 14.6 µs | 8.6 µs | 5,358 | `gld-kiln` | 20.7 µs | 8.34 µs | 5,358 | 0.81× | 0.81× |
| [Zig](../dashboard/index.html?lang=zig&data=message@n=100&mode=bytes) | 1.38 µs | 4.27 µs | 5,358 | `comptime-bin` | 1.78 µs | 3.34 µs | 5,758 | 1.10× | 1.04× |

Batching does not erase a bridge. It changes when the bridge matters.

Python is the clearest benefit. At $N = 100$ the Assembly row is 0.37× the Python Kiln port, and 1.24× `msgspec-msgpack`. One native call that encodes the whole batch beats a port that does more work per record, and a highly tuned in-language codec still leads.

JavaScript is the clearest cost. The batch is one addon call, and that call is 5.41× the JavaScript Kiln port on the same 5,358 bytes. Preparing a hundred messages for the native codec, and copying the results back, dominates the shared library. Go stays at 1.63× its port. The cgo tax shrinks from the single-record 2.04× and remains visible.

C++ shows why the peer's standard matters. The Assembly row is 1.07× the C++ Kiln port, a tie on the same bytes, and 2.60× `capnproto`. Cap'n Proto is faster and larger (7,600 bytes against 5,358). The Assembly row is a competitive Kiln, and it is not the fastest C++ serializer on this batch.

Fortran moves from a near tie at $N = 1$ to 0.52× `custom-binary` at $N = 100$. The private Fortran layout is still a few hundred bytes smaller. The Assembly batch is faster. Kotlin stays ahead of Thrift (0.40×) at nearly the same size.

C's read column is about 25 µs for both Kiln rows, and the writes are about 2 µs. The combined ratio of 0.98× is the two reads. There is nothing to choose on speed.

## A borrowed matrix

`tensor_view` is the 1024×1024 `float32` matrix, and the timed read must borrow the encoded payload. See [Tensor](tensor.md) and [Zero-copy](../theory/201/zero-copy.md). On every language that publishes this cell, the fastest peer is `gld-kiln`. Safetensors and Arrow are on some of these languages and are slower than that port, so the table is also the same-wire comparison.

| Language | Assembly write | read | bytes | `gld-kiln` write | read | bytes | ÷ peer |
|---|---:|---:|---:|---:|---:|---:|---:|
| [C](../dashboard/index.html?lang=c&data=tensor_view@n=1&mode=bytes) | 289 µs | 1.71 µs | 4,194,496 | 1.04 ms | 2.63 µs | 4,194,316 | 0.28× |
| [C++](../dashboard/index.html?lang=cpp&data=tensor_view@n=1&mode=bytes) | 1.48 ms | 1.74 µs | 4,194,496 | 694 µs | 455 ns | 4,194,316 | 2.14× |
| [C#](../dashboard/index.html?lang=csharp&data=tensor_view@n=1&mode=bytes) | 1.16 ms | 1.96 µs | 4,194,496 | 2.03 ms | 1.96 µs | 4,194,316 | 0.57× |
| [Go](../dashboard/index.html?lang=go&data=tensor_view@n=1&mode=bytes) | 397 µs | 950 ns | 4,194,496 | 490 µs | 972 ns | 4,194,316 | 0.81× |
| [Java](../dashboard/index.html?lang=java&data=tensor_view@n=1&mode=bytes) | 522 µs | 1.67 µs | 4,194,496 | 231 µs | 1.91 µs | 4,194,316 | 2.25× |
| [JavaScript](../dashboard/index.html?lang=javascript&data=tensor_view@n=1&mode=bytes) | 374 µs | 14.7 µs | 4,194,496 | 257 µs | 10.7 µs | 4,194,316 | 1.45× |
| [Mojo](../dashboard/index.html?lang=mojo&data=tensor_view@n=1&mode=bytes) | 144 µs | 327 ns | 4,194,496 | 325 µs | 277 ns | 4,194,316 | 0.44× |
| [Python](../dashboard/index.html?lang=python&data=tensor_view@n=1&mode=bytes) | 618 µs | 8.17 µs | 4,194,496 | 265 µs | 8.68 µs | 4,194,316 | 2.29× |
| [Rust](../dashboard/index.html?lang=rust&data=tensor_view@n=1&mode=bytes) | 755 µs | 3.97 µs | 4,194,496 | 513 µs | 1.77 µs | 4,194,316 | 1.47× |
| [Swift](../dashboard/index.html?lang=swift&data=tensor_view@n=1&mode=bytes) | 606 µs | 2.06 µs | 4,194,496 | 645 µs | 1.11 µs | 4,194,316 | 0.94× |
| [Zig](../dashboard/index.html?lang=zig&data=tensor_view@n=1&mode=bytes) | 144 µs | 390 ns | 4,194,496 | 789 µs | 14.4 µs | 4,194,316 | 0.18× |

Look at the read column before the ratio.

The Assembly read is under 2 µs in C, C++, C#, Java, and Swift, under 1 µs in Go, and 327 ns in Mojo and 390 ns in Zig. That is the borrowed view: validate the directory, then hand back a pointer to the matrix. JavaScript (14.7 µs), Python (8.17 µs), and Rust (3.97 µs) pay more to expose that pointer as a language value, and they are still far below the cost of copying 4 MiB.

The combined ratio follows the write. Zig's Assembly write is 144 µs against the port's 789 µs, so the row is 0.18×. The port's read on that cell is 14.4 µs, beside the Assembly view at 390 ns. C and Mojo win on the write as well. C++ is at 2.14× because the Assembly write is 1.48 ms and the port writes the matrix in 694 µs, while both reads are a view. Java (2.25×) and Python (2.29×) lose on the write too: the port writes the matrix in 231 µs and 265 µs, and the Assembly write, bridge included, takes 522 µs and 618 µs.

Go is the bridge story in miniature. On one small message, cgo made the Assembly row twice the port. On this matrix the copy dominates, the read is a view in both rows (950 ns and 972 ns), and the Assembly row is 0.81× the port.

Swift is a tie on the combined time (0.94×). Both reads are a view. The writes are 606 µs and 645 µs.

Usefulness follows the job. If the program writes a matrix once and then reads it many times as a view, the read column is the number that matters, and the Assembly view is cheap in every language here. If the program writes the matrix on the hot path, compare the write column with the language port before choosing the shared library. The 180 extra framing bytes do not decide a 4 MiB payload.

## One column of a large table

`table_project` at $N = 10000$ writes a wide table and times a read that returns the first column. The Assembly adapter skips to that column in the directory instead of decoding the other columns. `gld-kiln` is not measured on columnar types, so every peer below is a different standard. C has this cell and no peer, so C is omitted.

| Language | Assembly write | read | bytes | Fastest peer | write | read | bytes | ÷ peer |
|---|---:|---:|---:|---|---:|---:|---:|---:|
| [C++](../dashboard/index.html?lang=cpp&data=table_project@n=10000&mode=bytes) | 991 µs | 24.6 µs | 1,869,761 | `protobuf` | 1.06 ms | 1.28 ms | 1,929,034 | 0.42× |
| [C#](../dashboard/index.html?lang=csharp&data=table_project@n=10000&mode=bytes) | 1.14 ms | 8.28 µs | 1,869,761 | `Google.Protobuf` | 1.7 ms | 2.86 ms | 1,929,034 | 0.24× |
| [Go](../dashboard/index.html?lang=go&data=table_project@n=10000&mode=bytes) | 501 µs | 30.9 µs | 1,869,761 | `sbe` | 963 µs | 154 µs | 1,949,673 | 0.47× |
| [Java](../dashboard/index.html?lang=java&data=table_project@n=10000&mode=bytes) | 1.32 ms | 40.8 µs | 1,869,761 | `sbe` | 1.14 ms | 901 µs | 1,949,677 | 0.67× |
| [JavaScript](../dashboard/index.html?lang=javascript&data=table_project@n=10000&mode=bytes) | 12.1 ms | 30 µs | 1,869,761 | `avsc` | 6.87 ms | 4.1 ms | 1,609,343 | 1.11× |
| [Kotlin](../dashboard/index.html?lang=kotlin&data=table_project@n=10000&mode=bytes) | 1.31 ms | 41.2 µs | 1,869,761 | `sbe` | 1.13 ms | 958 µs | 1,949,677 | 0.65× |
| [Mojo](../dashboard/index.html?lang=mojo&data=table_project@n=10000&mode=bytes) | 703 µs | 3.02 µs | 1,869,933 | `arrow-ipc` | 15.3 ms | 4.36 ms | 1,872,608 | 0.04× |
| [Python](../dashboard/index.html?lang=python&data=table_project@n=10000&mode=bytes) | 2.14 ms | 52.2 µs | 1,869,761 | `protobuf` | 1.91 ms | 2.89 ms | 1,929,034 | 0.45× |
| [Rust](../dashboard/index.html?lang=rust&data=table_project@n=10000&mode=bytes) | 389 µs | 6.42 µs | 1,863,037 | `sbe` | 230 µs | 958 µs | 1,942,949 | 0.33× |

The read is the concept, and it is the same shape everywhere. The Assembly read stays between 3 µs and 52 µs. The peer read is 154 µs (Go `sbe`) up to 4.36 ms (Mojo `arrow-ipc`), because those readers still reconstruct much more of the table. A program that writes the table rarely and reads one column often is the job this layout is for.

The write does not get that shortcut. JavaScript writes the table in 12.1 ms and reads one column in 30 µs, and the combined time is 1.11× `avsc` because the write lost. The cheap read is real, and it is not enough when the write is the hot path. Mojo's 0.04× is a real gap against `arrow-ipc` on this cell, and Arrow is doing a different job (a columnar file format with its own framing). Read the peer's standard before quoting the ratio as an implementation result.

Rust's Assembly write (389 µs) is slower than `sbe`'s write (230 µs). The combined win (0.33×) is the read: 6.42 µs against 958 µs. That is the column skip, visible beside a write that did not win.

`grid_window` is the same idea on a numeric grid: the timed read copies a window, and the full `grid` read copies the array. In Fortran the full grid loses to `gld-arrow` (782 µs combined against 370 µs). The window flips it. The Assembly window read is 22.1 µs, the combined time is 207 µs, and Arrow's combined time is 218 µs (0.95×, essentially a tie, with the Assembly row first). In C the window read is 15.7 µs and the combined time is 151 µs against HDF5 at 1.95 ms. HDF5 is a file library, so that gap includes HDF5's own work. The pattern is still the one in the table above. A partial read is cheap when the layout allows it, and a full copy is a different measurement.

## Where the row is the fastest peer

Counting every published cell that has at least one other serializer, the Assembly row has the lowest combined median on:

| Language | Cells with a peer | Times Assembly is fastest |
|---|---:|---:|
| C | 17 | 8 |
| C++ | 27 | 15 |
| C# | 27 | 17 |
| Fortran | 12 | 10 |
| Go | 25 | 12 |
| Java | 25 | 13 |
| JavaScript | 27 | 4 |
| Kotlin | 20 | 15 |
| Mojo | 17 | 17 |
| Python | 24 | 11 |
| Rust | 27 | 9 |
| Swift | 15 | 6 |
| Zig | 15 | 5 |

The count mixes suite, columnar, array, and tensor cells. A win over Arrow, Parquet, or HDF5 is in the count, and those libraries are carrying file structure this codec does not. Mojo is fastest on all 17 published cells, and several of those peers are file formats. JavaScript is fastest on 4 of 27, which matches the addon cost on small and medium records. Use the count as a map. Use the tables above to decide a job.

## Trade-offs

**Schema in the program, small records.** Suite messages are 47 to 60 bytes. The JavaScript JSON text of the same record is 168 bytes. The reader must already know the field order. A public API meant for people, browsers, or untyped logs is a poor fit. An internal service that shares one schema is the fit. Schema evolution is a program change on both sides, coordinated together.

**The bridge you ship.** A direct C call (C, C++, Rust, Zig, Swift, Fortran) can sit next to the best in-language codec, especially once the batch or the payload grows. JNI and a CPython extension win against the slower language ports (Java, Python) and can still lose to a tuned in-language codec, or lose on a 4 MiB write the port already copies well. cgo (Go) and the Node addon (JavaScript) are the expensive doors. They remain visible at $N = 100$ messages. A team that already avoids cgo or native Node addons in production should treat that operational limit as part of the result.

**Safety stays on the timed path.** UTF-8 checking is enabled in every language. A hostile count fails before the library allocates. Those checks are inside the measured call. Turning them off would be a different row.

**The borrowed view has a lifetime.** `tensor_view` is fast because the matrix stays in the encoded buffer. The caller keeps that buffer alive for as long as the view is used. A view that outlives the buffer is a bug in the caller. Owned `tensor` pays the copy and does not have that lifetime.

**One library, one CPU.** Shipping `gld-kiln-asm` means shipping Linux x86-64 Assembly, plus the small bridge in each language. The language ports build with the language's normal toolchain and run on the architectures that toolchain supports. The shared codec is easier to audit once, and it does not travel to a machine the assembler does not target.

**Framing on tensors.** The KLNT directory costs 192 bytes on a single matrix and a few hundred bytes on `prompt`, `shard`, and `request`. Against a 4 MiB matrix that is noise. Against a 24 KB prompt it is a few percent. Suite records do not pay it: their sizes match the language port.

**PHP, and any language with no native door.** Feasibility is a property of the runtime you actually ship. A static PHP that cannot load a library does not become an Assembly language because the codec exists.

## What a single session does not settle

These ratios do not say that Assembly is the fastest serializer in general, or that a language port should be replaced everywhere.

A ratio between about 0.85× and 1.20× on one session (C, C++, C#, Swift, and Zig on one message) needs a repeated session before anyone treats it as a lead. See [Claims and replication](CLAIMS_AND_REPLICATION.md).

The fastest peer on a cell is the fastest published row for that job. It is often a different standard. Cap'n Proto, Thrift, SBE, Protobuf, MessagePack, JSON, and the private positional codecs in this suite are answers to different constraints. Bytes, schema ownership, and the bridge are part of the choice. The combined time is one column of it.

The Assembly library's own 2.7 ns figure is a pinned-core measurement of a smaller message, with no language values to build. It explains the door. Treat it as that separate measurement when you set it next to these medians.

## A way to study it

Pick one language you ship.

1. Open `message` at $N = 1$ from the link in the first table. Find `gld-kiln-asm` and the fastest peer. Decide whether the gap is the door or the bytes.
2. Switch to $N = 100$. See whether the ratio shrinks, grows, or stays.
3. If the language has `tensor_view`, open that cell and read the read column and the write column separately.
4. If the language has `table_project`, open $N = 10000$ and compare the read with the peer's read.
5. Write down the job you actually have: a record a person will read, a short internal message, a column you project, or a matrix you can borrow. The useful row is the one that matches that job.

The same method works on any later shared codec. Hold the language, the data type, and the batch size fixed. Name the bridge. Separate the write from the read. Compare once with the fastest peer, and once with the other implementation of the same standard. Keep the session, the host, and the fidelity next to the ratio.
