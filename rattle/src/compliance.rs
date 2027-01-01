//! Score compliance/data/kiln/v2.json with gld-kiln-rattle.
//!
//! Accept cases must decode and re-encode to the same bytes.
//! Reject cases must return the named error.

use std::env;
use std::fs;

use kiln::{decode, decode_framed, encode, encode_framed, Schema};

fn decode_hex(text: &str) -> Vec<u8> {
    let bytes = text.as_bytes();
    let mut out = Vec::with_capacity(bytes.len() / 2);
    let val = |c: u8| match c {
        b'0'..=b'9' => c - b'0',
        b'a'..=b'f' => c - b'a' + 10,
        b'A'..=b'F' => c - b'A' + 10,
        _ => 0,
    };
    let mut i = 0;
    while i + 1 < bytes.len() {
        out.push((val(bytes[i]) << 4) | val(bytes[i + 1]));
        i += 2;
    }
    out
}

fn parse_ty(text: &str) -> Schema {
    if let Some(rest) = text.strip_prefix("struct{") {
        let rest = rest.strip_suffix('}').unwrap_or(rest);
        let mut fields = Vec::new();
        if !rest.is_empty() {
            for part in rest.split(',') {
                let (name, ty) = part.split_once(':').unwrap_or((part, "i32"));
                fields.push((name.to_string(), parse_ty(ty)));
            }
        }
        return Schema::Struct(fields);
    }
    if let Some(inner) = text.strip_prefix("list<").and_then(|s| s.strip_suffix('>')) {
        return Schema::list(parse_ty(inner));
    }
    match text {
        "bool" => Schema::Bool,
        "i8" => Schema::I8,
        "i16" => Schema::I16,
        "i32" => Schema::I32,
        "i64" | "int" => Schema::I64,
        "u8" => Schema::U8,
        "u16" => Schema::U16,
        "u32" => Schema::U32,
        "u64" | "uint" => Schema::U64,
        "f32" => Schema::F32,
        "f64" => Schema::F64,
        "str" => Schema::Str,
        "tensors" => Schema::Tensors,
        other => panic!("unknown type {other}"),
    }
}

fn case_schema(value: &kiln::json::Json) -> (Schema, bool) {
    if let Some(name) = value.as_str() {
        return match name {
            "tensor-v2" => (Schema::Tensors, false),
            "frame" => (
                Schema::struct_fields([("id", Schema::I64), ("batch", Schema::Tensors)]),
                true,
            ),
            other => panic!("unknown schema {other}"),
        };
    }
    let obj = value.as_object().expect("schema");
    match obj.get("type").and_then(|v| v.as_str()).unwrap_or("") {
        "list" => (
            Schema::list(parse_ty(obj.get("element").and_then(|v| v.as_str()).unwrap_or("i32"))),
            false,
        ),
        "struct" => {
            let mut fields = Vec::new();
            if let Some(items) = obj.get("fields").and_then(|v| v.as_array()) {
                for item in items {
                    let text = item.as_str().unwrap_or("");
                    let (name, ty) = text.split_once(':').unwrap_or((text, "i32"));
                    fields.push((name.to_string(), parse_ty(ty)));
                }
            }
            (Schema::Struct(fields), false)
        }
        other => panic!("schema type {other}"),
    }
}

fn escape(text: &str) -> String {
    let mut out = String::new();
    for ch in text.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            _ => out.push(ch),
        }
    }
    out
}

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    if args.len() < 2 {
        eprintln!("usage: compliance CATALOG OUT");
        std::process::exit(2);
    }
    let raw = fs::read_to_string(&args[0]).expect("catalog");
    let doc = kiln::json::Json::parse(&raw).expect("json");
    let cases = doc.get("cases").and_then(|v| v.as_array()).expect("cases");
    let mut body = String::new();
    let mut passed = 0u64;
    let mut failed = 0u64;
    for (index, case) in cases.iter().enumerate() {
        let id = case.get("id").and_then(|v| v.as_str()).unwrap_or("");
        let expect = case.get("expect").and_then(|v| v.as_str()).unwrap_or("");
        let input = decode_hex(case.get("input").and_then(|v| v.as_str()).unwrap_or(""));
        let (schema, framed) = case_schema(case.get("schema").expect("schema"));
        let (outcome, observed, detail) = if expect == "reject" {
            let want = case.get("error").and_then(|v| v.as_str()).unwrap_or("");
            let decoded = if framed { decode_framed(&schema, &input) } else { decode(&schema, &input) };
            match decoded {
                Err(error) if error.name() == want => ("pass", "ok".to_string(), String::new()),
                Err(error) => ("fail", error.name().to_string(), format!("expected {want}")),
                Ok(_) => ("fail", "accepted".to_string(), format!("expected {want}")),
            }
        } else {
            let decoded = if framed { decode_framed(&schema, &input) } else { decode(&schema, &input) };
            match decoded {
                Ok(value) => {
                    let again = if framed {
                        encode_framed(&schema, &value)
                    } else {
                        encode(&schema, &value)
                    };
                    match again {
                        Ok(bytes) if bytes == input => ("pass", "ok".to_string(), String::new()),
                        Ok(bytes) => ("fail", "re-encode".to_string(), format!("length {} input {}", bytes.len(), input.len())),
                        Err(error) => ("fail", error.name().to_string(), "re-encode".into()),
                    }
                }
                Err(error) => ("fail", error.name().to_string(), "accept case rejected".into()),
            }
        };
        if outcome == "pass" { passed += 1; } else { failed += 1; }
        if index > 0 { body.push(','); }
        body.push_str(&format!(
            "{{\"id\":\"{}\",\"outcome\":\"{outcome}\",\"observed\":\"{}\",\"detail\":\"{}\"}}",
            escape(id),
            escape(&observed),
            escape(&detail)
        ));
    }
    let doc = format!(
        "{{\"language\":\"rattle\",\"serializer\":\"gld-kiln\",\"serializer_version\":\"{}\",\"pin\":\"gld-kiln-rattle 0.3.0\",\"passed\":{passed},\"failed\":{failed},\"cases\":[{body}]}}",
        kiln::VERSION
    );
    fs::write(&args[1], doc).expect("write");
    eprintln!("rattle compliance: {passed} pass, {failed} fail");
    if failed != 0 {
        std::process::exit(1);
    }
}
