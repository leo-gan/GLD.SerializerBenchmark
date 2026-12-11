//! Rust compliance runner — same catalog as Python.
//!
//!   cargo run --quiet --bin compliance -- --json-out ../../logs/compliance/rust.json

use anyhow::{Context, Result};
use arrow::array::{Array, Int32Array, Int64Array};
use arrow::ipc::reader::StreamReader;
use parquet::arrow::arrow_reader::ParquetRecordBatchReaderBuilder;
use serde_json::{json, Map, Value};
use std::collections::BTreeMap;
use std::fs;
use std::io::Cursor;
use std::panic::{catch_unwind, AssertUnwindSafe};
use std::path::{Path, PathBuf};
use std::str::FromStr;

struct Adapter {
    name: &'static str,
    format: &'static str,
    version: String,
    decode: fn(&[u8], &str) -> Result<Value>,
}

fn main() -> Result<()> {
    std::thread::Builder::new()
        .name("compliance".into())
        .stack_size(16 * 1024 * 1024)
        .spawn(run)
        .context("spawn")?
        .join()
        .map_err(|_| anyhow::anyhow!("compliance thread panicked"))?
}

fn run() -> Result<()> {
    let mut json_out = None::<PathBuf>;
    let mut formats: Vec<String> = Vec::new();
    let mut args = std::env::args().skip(1);
    while let Some(a) = args.next() {
        match a.as_str() {
            "--json-out" | "-o" => json_out = args.next().map(PathBuf::from),
            "--format" | "-f" => {
                if let Some(f) = args.next() {
                    formats.push(f.to_lowercase());
                }
            }
            _ => {}
        }
    }
    let root = repo_root()?;
    let mut suites = load_suites(&root.join("compliance/data"))?;
    if !formats.is_empty() {
        suites.retain(|s| formats.iter().any(|f| f == s["format"].as_str().unwrap_or("")));
    }
    let adapters = builtin();
    let mut adapter_errs = Vec::new();
    let adapters = filter_by_mapping(&root, "rust", adapters, &mut adapter_errs);
    let mut by_fmt: BTreeMap<&str, Vec<&Adapter>> = BTreeMap::new();
    for a in &adapters {
        by_fmt.entry(a.format).or_default().push(a);
    }
    let mut results = Vec::new();
    for suite in &suites {
        let fmt = suite["format"].as_str().unwrap_or("");
        let chosen = by_fmt.get(fmt).cloned().unwrap_or_default();
        if chosen.is_empty() {
            adapter_errs.push(format!(
                "No adapter registered for format {} ({} ({}))",
                fmt,
                suite["standard"].as_str().unwrap_or(""),
                suite["version"].as_str().unwrap_or("")
            ));
            continue;
        }
        let cases = suite["cases"].as_array().cloned().unwrap_or_default();
        for a in chosen {
            for c in &cases {
                results.push(run_one(suite, c, a));
            }
        }
    }
    print_summary(&results, &adapter_errs);
    if let Some(path) = json_out {
        write_report(&path, &results, &adapter_errs)?;
        println!("\nWrote {}", path.display());
    }
    Ok(())
}

fn filter_by_mapping(root: &Path, language: &str, adapters: Vec<Adapter>, errs: &mut Vec<String>) -> Vec<Adapter> {
    let path = root.join("compliance/serializer-standards.json");
    let raw = match fs::read_to_string(&path) {
        Ok(s) => s,
        Err(e) => {
            errs.push(format!("missing mapping file: {e}"));
            return adapters;
        }
    };
    let doc: Value = match serde_json::from_str(&raw) {
        Ok(v) => v,
        Err(e) => {
            errs.push(format!("invalid mapping file: {e}"));
            return adapters;
        }
    };
    let mut allow = std::collections::HashSet::<String>::new();
    if let Some(slice) = doc.pointer(&format!("/languages/{language}")).and_then(|v| v.as_object()) {
        for (name, fmts) in slice {
            if let Some(arr) = fmts.as_array() {
                for fmt in arr {
                    if let Some(f) = fmt.as_str() {
                        allow.insert(format!("{name}\0{f}"));
                    }
                }
            }
        }
    }
    adapters
        .into_iter()
        .filter(|a| allow.contains(&format!("{}\0{}", a.name, a.format)))
        .collect()
}

fn repo_root() -> Result<PathBuf> {
    let mut dir = std::env::current_dir()?;
    for _ in 0..8 {
        if dir.join("compliance/data").is_dir() {
            return Ok(dir);
        }
        if !dir.pop() {
            break;
        }
    }
    anyhow::bail!("cannot locate compliance/data")
}

fn load_suites(root: &Path) -> Result<Vec<Value>> {
    let mut suites = Vec::new();
    for fmt in fs::read_dir(root).with_context(|| format!("read {}", root.display()))? {
        let fmt = fmt?;
        if !fmt.file_type()?.is_dir() {
            continue;
        }
        for ent in fs::read_dir(fmt.path())? {
            let ent = ent?;
            let name = ent.file_name().to_string_lossy().into_owned();
            if !name.ends_with(".json") || name.starts_with('_') {
                continue;
            }
            let raw: Value = serde_json::from_str(&fs::read_to_string(ent.path())?)?;
            if raw.get("cases").and_then(|c| c.as_array()).map(|a| !a.is_empty()).unwrap_or(false) {
                suites.push(raw);
            }
        }
    }
    if suites.is_empty() {
        anyhow::bail!("no compliance suites under {}", root.display());
    }
    Ok(suites)
}

fn input_bytes(c: &Value) -> Result<Vec<u8>> {
    let enc = c.get("input_encoding").and_then(|v| v.as_str()).unwrap_or("utf-8");
    let input = c.get("input").and_then(|v| v.as_str()).unwrap_or("");
    if enc == "hex" {
        let compact: String = input.chars().filter(|ch| !ch.is_whitespace()).collect();
        if compact.is_empty() {
            return Ok(Vec::new());
        }
        return Ok(hex_decode(&compact)?);
    }
    Ok(input.as_bytes().to_vec())
}

fn ctoon_value_to_json(v: &ctoon::Value) -> serde_json::Value {
    match v {
        ctoon::Value::Null => serde_json::Value::Null,
        ctoon::Value::Bool(b) => serde_json::Value::Bool(*b),
        ctoon::Value::Uint(n) => serde_json::Value::Number((*n).into()),
        ctoon::Value::Sint(n) => serde_json::Value::Number((*n).into()),
        ctoon::Value::Real(n) => serde_json::Number::from_f64(*n)
            .map(serde_json::Value::Number)
            .unwrap_or(serde_json::Value::Null),
        ctoon::Value::Str(s) => serde_json::Value::String(s.clone()),
        ctoon::Value::Array(items) => {
            serde_json::Value::Array(items.iter().map(ctoon_value_to_json).collect())
        }
        ctoon::Value::Object(fields) => {
            let mut map = serde_json::Map::new();
            for (k, child) in fields {
                map.insert(k.clone(), ctoon_value_to_json(child));
            }
            serde_json::Value::Object(map)
        }
    }
}

fn too_deep(b: &[u8]) -> bool {
    b.len() > 200_000 || b.iter().filter(|&&c| c == b'[' || c == b'{').count() > 4_000
}

fn hex_decode(s: &str) -> Result<Vec<u8>> {
    if s.len() % 2 != 0 {
        anyhow::bail!("odd hex");
    }
    let mut out = Vec::with_capacity(s.len() / 2);
    let bytes = s.as_bytes();
    for i in (0..bytes.len()).step_by(2) {
        let n = u8::from_str_radix(std::str::from_utf8(&bytes[i..i + 2])?, 16)?;
        out.push(n);
    }
    Ok(out)
}

include!(concat!(env!("OUT_DIR"), "/dep_versions.rs"));

fn decode_safetensors(bytes: &[u8], _: &str) -> Result<Value> {
    let tensors = safetensors::SafeTensors::deserialize(bytes)
        .map_err(|err| anyhow::anyhow!("safetensors: {err}"))?;
    if tensors.is_empty() {
        anyhow::bail!("safetensors document has no tensors");
    }
    Ok(Value::Null)
}

fn builtin() -> Vec<Adapter> {
    vec![
        Adapter {
            name: "serde_json",
            format: "json",
            version: crate_version("serde_json").to_string(),
            decode: |b, _| {
                if too_deep(b) {
                    anyhow::bail!("input too nested for this runner");
                }
                Ok(serde_json::from_slice(b)?)
            },
        },
        Adapter {
            name: "sonic-rs",
            format: "json",
            version: crate_version("sonic-rs").to_string(),
            decode: |b, _| {
                if too_deep(b) {
                    anyhow::bail!("input too nested for this runner");
                }
                let v: serde_json::Value = sonic_rs::from_slice(b).map_err(|e| anyhow::anyhow!("{e}"))?;
                Ok(v)
            },
        },
        Adapter {
            name: "serde_yaml",
            format: "yaml",
            version: crate_version("serde_yaml").to_string(),
            decode: |b, _| {
                let v: serde_json::Value = serde_yaml::from_slice(b)?;
                Ok(v)
            },
        },
        Adapter {
            name: "toml",
            format: "toml",
            version: crate_version("toml").to_string(),
            decode: |b, _| {
                let text = std::str::from_utf8(b)?;
                let v: serde_json::Value = toml::from_str(text)?;
                Ok(v)
            },
        },
        Adapter {
            name: "toon-format",
            format: "toon",
            version: crate_version("toon-format").to_string(),
            decode: |b, _| {
                let text = std::str::from_utf8(b)?;
                let v: serde_json::Value = toon_format::decode_default(text)?;
                Ok(v)
            },
        },
        Adapter {
            name: "ctoon",
            format: "toon",
            version: crate_version("ctoon").to_string(),
            decode: |b, _| {
                let text = std::str::from_utf8(b)?;
                let value = ctoon::loads(text).map_err(|e| anyhow::anyhow!("{e}"))?;
                Ok(ctoon_value_to_json(&value))
            },
        },
        Adapter {
            name: "tru",
            format: "toon",
            version: crate_version("tru").to_string(),
            decode: |b, _| {
                let text = std::str::from_utf8(b)?;
                let parsed = toon::try_decode(text, None).map_err(|e| anyhow::anyhow!("{e}"))?;
                Ok(serde_json::Value::from(parsed))
            },
        },
        Adapter {
            name: "ciborium",
            format: "cbor",
            version: crate_version("ciborium").to_string(),
            decode: |b, _| {
                let v: serde_json::Value = ciborium::from_reader(b).map_err(|e| anyhow::anyhow!("{e}"))?;
                Ok(v)
            },
        },
        Adapter {
            name: "scuffle-amf0",
            format: "amf0",
            version: crate_version("scuffle-amf0").to_string(),
            decode: |b, _| {
                let result = catch_unwind(AssertUnwindSafe(|| scuffle_amf0::from_slice::<serde_json::Value>(b)));
                match result {
                    Ok(Ok(v)) => Ok(v),
                    Ok(Err(e)) => anyhow::bail!("{e}"),
                    Err(_) => anyhow::bail!("scuffle-amf0 panicked"),
                }
            },
        },
        Adapter {
            name: "rmp-serde",
            format: "msgpack",
            version: crate_version("rmp-serde").to_string(),
            decode: |b, _| {
                let v: serde_json::Value = rmp_serde::from_slice(b).map_err(|e| anyhow::anyhow!("{e}"))?;
                Ok(v)
            },
        },
        Adapter {
            name: "bson",
            format: "bson",
            version: crate_version("bson").to_string(),
            decode: |b, _| {
                let doc = bson::Document::from_reader(&mut std::io::Cursor::new(b))?;
                Ok(serde_json::to_value(doc)?)
            },
        },
        Adapter {
            name: "ion-rs",
            format: "ion",
            version: crate_version("ion-rs").to_string(),
            decode: |b, _| {
                // Element walk accepts Ion-only types (symbols, decimals, sexps).
                let seq = ion_rs::Element::read_all(b).map_err(|e| anyhow::anyhow!("{e}"))?;
                Ok(Value::from(seq.len() as u64))
            },
        },
        Adapter {
            name: "flexbuffers",
            format: "flatbuffers",
            version: crate_version("flexbuffers").to_string(),
            decode: |b, _| {
                let _ = flexbuffers::Reader::get_root(b).map_err(|e| anyhow::anyhow!("{e}"))?;
                Ok(Value::Null)
            },
        },
        Adapter {
            name: "prost",
            format: "protobuf",
            version: crate_version("prost").to_string(),
            decode: decode_protobuf,
        },
        Adapter {
            name: "simd-json",
            format: "json",
            version: crate_version("simd-json").to_string(),
            decode: |b, _| {
                if too_deep(b) {
                    anyhow::bail!("input too nested for this runner");
                }
                let mut owned = b.to_vec();
                let v: serde_json::Value = simd_json::serde::from_slice(&mut owned)?;
                Ok(v)
            },
        },
        Adapter {
            name: "minicbor",
            format: "cbor",
            version: crate_version("minicbor").to_string(),
            decode: |b, _| {
                let mut dec = minicbor::Decoder::new(b);
                dec.skip().map_err(|e| anyhow::anyhow!("{e}"))?;
                Ok(Value::Null)
            },
        },
        Adapter {
            name: "serde_avro_fast",
            format: "avro",
            version: crate_version("serde_avro_fast").to_string(),
            decode: decode_avro,
        },
        Adapter {
            name: "arrow-ipc",
            format: "arrow",
            version: crate_version("arrow").to_string(),
            decode: decode_arrow_ipc,
        },
        Adapter {
            name: "parquet",
            format: "parquet",
            version: crate_version("parquet").to_string(),
            decode: decode_parquet,
        },
        Adapter {
            name: "parquet-uncompressed",
            format: "parquet",
            version: crate_version("parquet").to_string(),
            decode: decode_parquet,
        },
        Adapter {
            name: "sbe",
            format: "sbe",
            version: "1.40.2".to_string(),
            decode: decode_sbe,
        },
        Adapter {
            name: "hdf5-metno",
            format: "hdf5",
            version: crate_version("hdf5-metno").to_string(),
            decode: decode_hdf5_metno,
        },
        Adapter {
            name: "safetensors",
            format: "safetensors",
            version: crate_version("safetensors").to_string(),
            decode: decode_safetensors,
        },
        #[cfg(has_kiln_asm)]
        Adapter {
            name: "gld-kiln-asm",
            format: "kiln",
            version: kiln_asm_compliance::version(),
            decode: kiln_asm_compliance::decode_kiln_asm,
        },
    ]
}

#[cfg(has_kiln_asm)]
mod kiln_asm_compliance {
    use anyhow::{bail, Result};
    use serde_json::{json, Value};
    use std::ffi::CStr;
    use std::os::raw::c_char;

    #[repr(C)]
    struct KilnArena {
        base: *mut u8,
        cur: *mut u8,
        end: *mut u8,
    }
    #[repr(C)]
    #[derive(Default)]
    struct KilnResult {
        bytes: u64,
        hash: u64,
    }
    #[repr(C)]
    #[derive(Clone, Copy)]
    struct KilnStr {
        ptr: *const u8,
        len: u64,
    }
    #[repr(C)]
    #[derive(Clone, Copy)]
    struct KilnTensor {
        name: *const u8,
        name_len: u64,
        layout: *const u8,
        layout_len: u64,
        data: *const u8,
        data_len: u64,
        shape: [u64; 8],
        dtype: u16,
        rank: u8,
        _pad0: u8,
        quant_scheme: u16,
        quant_axis: u16,
        group_size: u32,
        scale_index: u32,
        outer_index: u32,
        block_size: u32,
        elem_count: u64,
    }
    #[repr(C)]
    #[derive(Clone, Copy)]
    struct KilnTensorDir {
        items: *mut KilnTensor,
        count: u64,
        block_length: u64,
        flags: u32,
        version: u32,
    }
    #[repr(C)]
    struct KilnIdTensors {
        id: i64,
        batch: KilnTensorDir,
    }

    extern "C" {
        fn kiln_asm_version() -> *const c_char;
        fn kiln_asm_err_name(err: u32) -> *const c_char;
        fn kiln_asm_dtype_name(dtype: u16) -> *const c_char;
        fn kiln_asm_decode_tensors(
            src: *const u8, len: usize, out: *mut KilnTensorDir,
            arena: *mut KilnArena, opts: *const std::ffi::c_void, res: *mut KilnResult,
        ) -> u32;
        fn kiln_asm_decode_id_tensors(
            src: *const u8, len: usize, out: *mut KilnIdTensors,
            arena: *mut KilnArena, opts: *const std::ffi::c_void, res: *mut KilnResult,
        ) -> u32;
        fn kiln_asm_decode_id_tensors_framed(
            src: *const u8, len: usize, out: *mut KilnIdTensors,
            arena: *mut KilnArena, opts: *const std::ffi::c_void, res: *mut KilnResult,
        ) -> u32;
        fn kiln_asm_decode_list_f32(
            src: *const u8, len: usize, out_items: *mut *const u8, out_count: *mut usize,
            arena: *mut KilnArena, opts: *const std::ffi::c_void, res: *mut KilnResult,
        ) -> u32;
        fn kiln_asm_decode_list_str(
            src: *const u8, len: usize, out_items: *mut *mut KilnStr, out_count: *mut usize,
            arena: *mut KilnArena, opts: *const std::ffi::c_void, res: *mut KilnResult,
        ) -> u32;
        fn kiln_asm_decode_list_i64_struct(
            src: *const u8, len: usize, out_items: *mut *const u8, out_count: *mut usize,
            arena: *mut KilnArena, opts: *const std::ffi::c_void, res: *mut KilnResult,
        ) -> u32;
    }

    pub fn version() -> String {
        unsafe { CStr::from_ptr(kiln_asm_version()).to_string_lossy().into_owned() }
    }

    fn err_str(err: u32) -> String {
        unsafe { CStr::from_ptr(kiln_asm_err_name(err)).to_string_lossy().into_owned() }
    }

    fn hex_lower(bytes: &[u8]) -> String {
        let mut s = String::with_capacity(bytes.len() * 2);
        for b in bytes {
            use std::fmt::Write;
            let _ = write!(&mut s, "{b:02x}");
        }
        s
    }

    unsafe fn dir_to_json(dir: &KilnTensorDir) -> Value {
        let mut flags = Vec::new();
        if (dir.flags & 1) != 0 {
            flags.push(Value::String("names".into()));
        }
        if (dir.flags & 2) != 0 {
            flags.push(Value::String("le".into()));
        }
        let n = dir.count as usize;
        let items = if n > 0 {
            std::slice::from_raw_parts(dir.items, n)
        } else {
            &[]
        };
        let mut tensors = Vec::with_capacity(n);
        for t in items {
            let name = if !t.name.is_null() {
                let s = std::slice::from_raw_parts(t.name, t.name_len as usize);
                Value::String(std::str::from_utf8_unchecked(s).to_owned())
            } else {
                Value::Null
            };
            let dn = kiln_asm_dtype_name(t.dtype);
            let dtype = if !dn.is_null() {
                Value::String(CStr::from_ptr(dn).to_string_lossy().into_owned())
            } else {
                json!(t.dtype)
            };
            let shape: Vec<u64> = t.shape[..t.rank as usize].to_vec();
            let data = if t.data_len > 0 {
                std::slice::from_raw_parts(t.data, t.data_len as usize)
            } else {
                &[]
            };
            tensors.push(json!({
                "name": name,
                "dtype": dtype,
                "shape": shape,
                "quant_scheme": t.quant_scheme,
                "data_hex": hex_lower(data),
            }));
        }
        json!({
            "version": dir.version,
            "flags": flags,
            "tensors": tensors,
            "block_length": dir.block_length,
        })
    }

    pub fn decode_kiln_asm(b: &[u8], schema: &str) -> Result<Value> {
        let mut arena_mem = vec![0u8; 65536];
        let mut arena = KilnArena {
            base: arena_mem.as_mut_ptr(),
            cur: arena_mem.as_mut_ptr(),
            end: unsafe { arena_mem.as_mut_ptr().add(arena_mem.len()) },
        };
        let mut res = KilnResult::default();
        if schema == "tensor-v2" {
            let mut dir: KilnTensorDir = unsafe { std::mem::zeroed() };
            let err = unsafe {
                kiln_asm_decode_tensors(b.as_ptr(), b.len(), &mut dir, &mut arena, std::ptr::null(), &mut res)
            };
            if err != 0 {
                bail!("{}", err_str(err));
            }
            return Ok(unsafe { dir_to_json(&dir) });
        }
        if schema == "frame" {
            let mut v: KilnIdTensors = unsafe { std::mem::zeroed() };
            let err = unsafe {
                kiln_asm_decode_id_tensors_framed(b.as_ptr(), b.len(), &mut v, &mut arena, std::ptr::null(), &mut res)
            };
            if err != 0 {
                bail!("{}", err_str(err));
            }
            return Ok(json!({
                "hash": res.hash,
                "id": v.id,
                "batch": unsafe { dir_to_json(&v.batch) },
            }));
        }
        if schema.starts_with('{') {
            let sc: Value = serde_json::from_str(schema)?;
            match sc.get("type").and_then(|v| v.as_str()).unwrap_or("") {
                "struct" => {
                    let mut v: KilnIdTensors = unsafe { std::mem::zeroed() };
                    let err = unsafe {
                        kiln_asm_decode_id_tensors(b.as_ptr(), b.len(), &mut v, &mut arena, std::ptr::null(), &mut res)
                    };
                    if err != 0 {
                        bail!("{}", err_str(err));
                    }
                    return Ok(json!({
                        "id": v.id,
                        "batch": unsafe { dir_to_json(&v.batch) },
                    }));
                }
                "list" => match sc.get("element").and_then(|v| v.as_str()).unwrap_or("") {
                    "f32" => {
                        let mut ptr: *const u8 = std::ptr::null();
                        let mut cnt: usize = 0;
                        let err = unsafe {
                            kiln_asm_decode_list_f32(b.as_ptr(), b.len(), &mut ptr, &mut cnt, &mut arena, std::ptr::null(), &mut res)
                        };
                        if err != 0 {
                            bail!("{}", err_str(err));
                        }
                        let mut arr = Vec::with_capacity(cnt);
                        for i in 0..cnt {
                            let val = unsafe { (ptr.add(i * 4) as *const f32).read_unaligned() };
                            arr.push(json!(val as f64));
                        }
                        return Ok(Value::Array(arr));
                    }
                    "str" => {
                        let mut ptr: *mut KilnStr = std::ptr::null_mut();
                        let mut cnt: usize = 0;
                        let err = unsafe {
                            kiln_asm_decode_list_str(b.as_ptr(), b.len(), &mut ptr, &mut cnt, &mut arena, std::ptr::null(), &mut res)
                        };
                        if err != 0 {
                            bail!("{}", err_str(err));
                        }
                        let mut arr = Vec::with_capacity(cnt);
                        for i in 0..cnt {
                            let ks = unsafe { *ptr.add(i) };
                            let s = if ks.len > 0 {
                                unsafe { std::str::from_utf8_unchecked(std::slice::from_raw_parts(ks.ptr, ks.len as usize)) }
                            } else {
                                ""
                            };
                            arr.push(Value::String(s.to_owned()));
                        }
                        return Ok(Value::Array(arr));
                    }
                    "struct{a:i64}" => {
                        let mut ptr: *const u8 = std::ptr::null();
                        let mut cnt: usize = 0;
                        let err = unsafe {
                            kiln_asm_decode_list_i64_struct(b.as_ptr(), b.len(), &mut ptr, &mut cnt, &mut arena, std::ptr::null(), &mut res)
                        };
                        if err != 0 {
                            bail!("{}", err_str(err));
                        }
                        let mut arr = Vec::with_capacity(cnt);
                        for i in 0..cnt {
                            let a = unsafe { (ptr.add(i * 8) as *const i64).read_unaligned() };
                            arr.push(json!({"a": a}));
                        }
                        return Ok(Value::Array(arr));
                    }
                    other => bail!("unsupported kiln list element: {other}"),
                },
                other => bail!("unsupported kiln schema type: {other}"),
            }
        }
        bail!("unsupported kiln schema: {schema}")
    }
}

/// hdf5-metno 0.15 has no safe is_hdf5. The crate already links libhdf5, so
/// this row calls H5Fis_hdf5. H5Fopen on a 9-byte prefix fails both accepts.
fn decode_hdf5_metno(bytes: &[u8], _: &str) -> Result<Value> {
    use std::io::Write;
    use std::os::raw::c_char;

    // hdf5-metno-sys links libhdf5 for the bench. This bin calls the C
    // symbols directly, so name the library here as well.
    #[link(name = "hdf5")]
    extern "C" {
        fn H5Fis_hdf5(name: *const c_char) -> i32;
        fn H5Eset_auto2(
            estack_id: i64,
            func: *const std::ffi::c_void,
            client_data: *mut std::ffi::c_void,
        ) -> i32;
    }

    let path = std::env::temp_dir().join(format!(
        "gld-cmp-h5-{}-{}.h5",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0)
    ));
    {
        let mut file = std::fs::File::create(&path)?;
        file.write_all(bytes)?;
    }
    let c_path = std::ffi::CString::new(path.to_string_lossy().as_bytes()).map_err(|e| anyhow::anyhow!("{e}"))?;
    let status = unsafe {
        let _ = H5Eset_auto2(0, std::ptr::null(), std::ptr::null_mut());
        H5Fis_hdf5(c_path.as_ptr())
    };
    let _ = std::fs::remove_file(&path);
    if status > 0 {
        Ok(Value::Bool(true))
    } else {
        anyhow::bail!("H5Fis_hdf5 rejected the file")
    }
}

fn decode_arrow_ipc(b: &[u8], _: &str) -> Result<Value> {
    let reader = StreamReader::try_new(Cursor::new(b), None).map_err(|e| anyhow::anyhow!("{e}"))?;
    rows_from_batches(reader)
}

fn decode_parquet(b: &[u8], _: &str) -> Result<Value> {
    let bytes = bytes::Bytes::from(b.to_vec());
    let reader = ParquetRecordBatchReaderBuilder::try_new(bytes)
        .map_err(|e| anyhow::anyhow!("{e}"))?
        .build()
        .map_err(|e| anyhow::anyhow!("{e}"))?;
    rows_from_batches(reader)
}

fn rows_from_batches<I, E>(reader: I) -> Result<Value>
where
    I: Iterator<Item = std::result::Result<arrow::record_batch::RecordBatch, E>>,
    E: std::fmt::Display,
{
    let mut rows = Vec::new();
    for batch in reader {
        let batch = batch.map_err(|e| anyhow::anyhow!("{e}"))?;
        let schema = batch.schema();
        for i in 0..batch.num_rows() {
            let mut obj = Map::new();
            for (c, field) in schema.fields().iter().enumerate() {
                obj.insert(field.name().clone(), arrow_cell(batch.column(c).as_ref(), i)?);
            }
            rows.push(Value::Object(obj));
        }
    }
    if rows.is_empty() {
        anyhow::bail!("columnar: no rows");
    }
    Ok(Value::Array(rows))
}

fn arrow_cell(array: &dyn Array, i: usize) -> Result<Value> {
    if array.is_null(i) {
        return Ok(Value::Null);
    }
    if let Some(col) = array.as_any().downcast_ref::<Int64Array>() {
        return Ok(Value::Number(col.value(i).into()));
    }
    if let Some(col) = array.as_any().downcast_ref::<Int32Array>() {
        return Ok(Value::Number((col.value(i) as i64).into()));
    }
    anyhow::bail!("unsupported arrow type {}", array.data_type())
}

fn decode_sbe(b: &[u8], _: &str) -> Result<Value> {
    let owned = b.to_vec();
    match catch_unwind(AssertUnwindSafe(|| decode_sbe_message(&owned))) {
        Ok(result) => result,
        Err(_) => anyhow::bail!("sbe: buffer too short"),
    }
}

fn decode_sbe_message(b: &[u8]) -> Result<Value> {
    use benchmark_v2::message_header_codec::{MessageHeaderDecoder, ENCODED_LENGTH};
    use benchmark_v2::signal_codec::decoder::SignalDecoder;
    use benchmark_v2::signal_codec::SBE_TEMPLATE_ID;
    use benchmark_v2::{ReadBuf, Reader};

    if b.len() < ENCODED_LENGTH {
        anyhow::bail!("sbe: short header");
    }
    let header = MessageHeaderDecoder::default().wrap(ReadBuf::new(b), 0);
    let template = header.template_id();
    if template != SBE_TEMPLATE_ID {
        anyhow::bail!("sbe: template {template}");
    }
    let block = header.block_length() as usize;
    if b.len() < ENCODED_LENGTH + block {
        anyhow::bail!("sbe: block shorter than blockLength");
    }
    let dec = SignalDecoder::default().header(header, 0);
    let seq = dec.seq();
    let ts = dec.ts();
    let price = dec.price_mantissa();
    let qty = dec.qty() as i64;
    let flags = dec.flags() as i64;
    let mut legs_dec = dec.legs_decoder();
    let mut legs = Vec::new();
    while legs_dec.advance().map_err(|e| anyhow::anyhow!("sbe legs: {e}"))?.is_some() {
        legs.push(json!({
            "leg_id": legs_dec.leg_id(),
            "leg_qty": legs_dec.leg_qty() as i64,
            "leg_pad": legs_dec.leg_pad() as i64,
        }));
    }
    let mut dec = legs_dec.parent().map_err(|e| anyhow::anyhow!("sbe signal parent: {e}"))?;
    let symbol_at = dec.symbol_decoder();
    let symbol = std::str::from_utf8(dec.get_buf().get_slice_at(symbol_at.0, symbol_at.1))
        .context("sbe symbol")?
        .to_string();
    let venue_at = dec.venue_decoder();
    let venue = std::str::from_utf8(dec.get_buf().get_slice_at(venue_at.0, venue_at.1))
        .context("sbe venue")?
        .to_string();
    Ok(json!({
        "seq": seq,
        "ts": ts,
        "price_mantissa": price,
        "qty": qty,
        "flags": flags,
        "legs": legs,
        "symbol": symbol,
        "venue": venue,
    }))
}

fn avro_schema_json(schema: &str) -> String {
    if schema.is_empty() {
        return "\"int\"".into();
    }
    let c = schema.as_bytes()[0];
    if c == b'{' || c == b'[' || c == b'"' {
        schema.to_string()
    } else {
        format!("\"{schema}\"")
    }
}

fn decode_avro(b: &[u8], schema: &str) -> anyhow::Result<Value> {
    let json = avro_schema_json(schema);
    let schema = serde_avro_fast::Schema::from_str(&json)?;
    let v: serde_json::Value = serde_avro_fast::from_datum_slice(b, &schema)?;
    Ok(v)
}

#[derive(Clone, PartialEq, prost::Message)]
struct PbDoc {
    #[prost(int32, tag = "1")]
    n: i32,
    #[prost(string, tag = "2")]
    s: String,
    #[prost(bool, tag = "3")]
    ok: bool,
    #[prost(int32, repeated, tag = "4")]
    tags: Vec<i32>,
}

fn decode_protobuf(b: &[u8], schema: &str) -> Result<Value> {
    let doc = if schema == "json" {
        pb_from_json(b)?
    } else {
        prost::Message::decode(b).map_err(|e| anyhow::anyhow!("{e}"))?
    };
    Ok(json!({"n": doc.n, "s": doc.s, "ok": doc.ok, "tags": doc.tags}))
}

fn pb_from_json(b: &[u8]) -> Result<PbDoc> {
    let v: Value = serde_json::from_slice(b)?;
    let obj = v.as_object().context("proto3 JSON message must be an object")?;
    let mut doc = PbDoc::default();
    if let Some(n) = obj.get("n") {
        if !n.is_null() {
            doc.n = pb_i32(n)?;
        }
    }
    if let Some(s) = obj.get("s") {
        if !s.is_null() {
            doc.s = s.as_str().context("s must be a string")?.to_string();
        }
    }
    if let Some(ok) = obj.get("ok") {
        if !ok.is_null() {
            doc.ok = ok.as_bool().context("ok must be a bool")?;
        }
    }
    if let Some(tags) = obj.get("tags") {
        if !tags.is_null() {
            let arr = tags.as_array().context("tags must be an array")?;
            for t in arr {
                doc.tags.push(pb_i32(t)?);
            }
        }
    }
    Ok(doc)
}

fn pb_i32(v: &Value) -> Result<i32> {
    if let Some(n) = v.as_i64() {
        return i32::try_from(n).context("int32 range");
    }
    if let Some(n) = v.as_u64() {
        return i32::try_from(n).context("int32 range");
    }
    if let Some(s) = v.as_str() {
        return s.parse::<i32>().context("int32 decimal string");
    }
    anyhow::bail!("int32 must be a number or digit string")
}

fn run_one(suite: &Value, c: &Value, a: &Adapter) -> Value {
    let mut base = json!({
        "id": c["id"], "language": "rust", "serializer": a.name, "serializer_version": a.version,
        "format": suite["format"], "standard": suite["standard"], "standard_url": suite["standard_url"],
        "version": suite["version"],
        "version_key": format!("{}.{}", suite["format"].as_str().unwrap_or(""), suite["version"].as_str().unwrap_or("")),
        "requirement": c["requirement"], "expect": c["expect"], "section": c["section"],
        "section_title": c["section_title"], "section_url": c["section_url"], "paragraph": c["paragraph"],
        "title": c["title"], "input": c["input"],
        "input_encoding": c.get("input_encoding").and_then(|v| v.as_str()).unwrap_or("utf-8"),
        "detail": "", "observed": "", "outcome": "pass",
    });
    let raw = match input_bytes(c) {
        Ok(b) => b,
        Err(e) => {
            base["outcome"] = json!("error");
            base["observed"] = json!(e.to_string());
            return base;
        }
    };
    let schema_owned: String;
    let schema = match c.get("schema") {
        Some(Value::String(s)) => s.as_str(),
        Some(v) if !v.is_null() => {
            schema_owned = v.to_string();
            schema_owned.as_str()
        }
        _ => "",
    };
    let decoded = (a.decode)(&raw, schema);
    let expect = c["expect"].as_str().unwrap_or("");
    match (expect, decoded) {
        ("any", Ok(v)) => {
            base["observed"] = json!(preview(&v));
        }
        ("any", Err(e)) => {
            base["observed"] = json!(e.to_string());
        }
        ("reject", Err(e)) => {
            base["observed"] = json!(e.to_string());
        }
        ("reject", Ok(v)) => {
            base["outcome"] = json!("fail");
            base["detail"] = json!("parser accepted input the spec requires to be rejected");
            base["observed"] = json!(format!("accepted as {}", preview(&v)));
        }
        (_, Err(e)) => {
            base["outcome"] = json!("fail");
            base["detail"] = json!("parser rejected input the spec requires to accept");
            base["observed"] = json!(e.to_string());
        }
        (_, Ok(v)) => {
            if c.get("decoded").is_some() && !values_equal(&c["decoded"], &v) {
                base["outcome"] = json!("fail");
                base["detail"] = json!("decoded value does not match the catalog case");
                base["observed"] = json!(format!("got {}, want {}", preview(&v), preview(&c["decoded"])));
            } else {
                base["observed"] = json!(preview(&v));
            }
        }
    }
    base
}

fn values_equal(expected: &Value, observed: &Value) -> bool {
    if let Some(obj) = expected.as_object() {
        if obj.len() == 1 {
            if let Some(hx) = obj.get("$hex").and_then(|v| v.as_str()) {
                if let Some(s) = observed.as_str() {
                    return s.as_bytes() == hex_decode(&hx.replace(' ', "")).ok().as_deref().unwrap_or(&[]);
                }
                return false;
            }
        }
    }
    if expected.is_null() {
        return observed.is_null();
    }
    if expected.is_boolean() {
        return expected == observed;
    }
    if expected.is_number() && observed.is_number() {
        return expected.as_f64() == observed.as_f64();
    }
    if expected.is_string() {
        return expected == observed;
    }
    if let (Some(a), Some(b)) = (expected.as_array(), observed.as_array()) {
        return a.len() == b.len() && a.iter().zip(b).all(|(x, y)| values_equal(x, y));
    }
    if let (Some(a), Some(b)) = (expected.as_object(), observed.as_object()) {
        return a.len() == b.len() && a.iter().all(|(k, v)| b.get(k).is_some_and(|o| values_equal(v, o)));
    }
    expected == observed
}

fn preview(v: &Value) -> String {
    let s = v.to_string();
    if s.len() <= 120 {
        return s;
    }
    let end = s
        .char_indices()
        .map(|(i, _)| i)
        .take_while(|i| *i <= 117)
        .last()
        .unwrap_or(0);
    format!("{}...", &s[..end])
}

fn print_summary(results: &[Value], adapter_errs: &[String]) {
    let mut p = 0;
    let mut f = 0;
    let mut s = 0;
    let mut e = 0;
    let mut by: BTreeMap<String, [i32; 3]> = BTreeMap::new();
    for r in results {
        match r["outcome"].as_str().unwrap_or("") {
            "pass" => p += 1,
            "fail" => f += 1,
            "skip" => s += 1,
            _ => e += 1,
        }
        let key = format!(
            "{} ({}) × {}",
            r["standard"].as_str().unwrap_or(""),
            r["version"].as_str().unwrap_or(""),
            r["serializer"].as_str().unwrap_or("")
        );
        let c = by.entry(key).or_insert([0, 0, 0]);
        match r["outcome"].as_str().unwrap_or("") {
            "pass" => c[0] += 1,
            "fail" => c[1] += 1,
            _ => c[2] += 1,
        }
    }
    println!("Serialization compliance (library deviations are catalogued, not a red build)");
    println!("  {p} pass  {f} fail  {s} skip  {e} error  {} total", results.len());
    if !adapter_errs.is_empty() {
        println!("  Adapter errors:");
        for a in adapter_errs {
            println!("    - {a}");
        }
    }
    println!("  By suite × adapter:");
    for (k, c) in &by {
        println!("    {k}: {} pass, {} fail, {} skip", c[0], c[1], c[2]);
    }
}

fn write_report(path: &Path, results: &[Value], adapter_errs: &[String]) -> Result<()> {
    let mut p = 0;
    let mut f = 0;
    let mut s = 0;
    let mut e = 0;
    let mut fmts = BTreeMap::new();
    for r in results {
        match r["outcome"].as_str().unwrap_or("") {
            "pass" => p += 1,
            "fail" => f += 1,
            "skip" => s += 1,
            _ => e += 1,
        }
        if let Some(fmt) = r["format"].as_str() {
            fmts.insert(fmt.to_string(), true);
        }
    }
    let doc = json!({
        "schema": "gld.dashboard.compliance/1",
        "generated_at": "",
        "language": "rust",
        "languages": ["rust"],
        "policy": "report-only",
        "scope": { "formats": fmts.keys().cloned().collect::<Vec<_>>() },
        "passed": p, "failed": f, "skipped": s, "errors": e,
        "catalog_errors": [],
        "serializer_errors": adapter_errs,
        "results": results,
    });
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    fs::write(path, serde_json::to_string_pretty(&doc)? + "\n")?;
    Ok(())
}
