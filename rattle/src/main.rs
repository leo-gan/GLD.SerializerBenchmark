//! gld-kiln benchmark runner for Rattle.
//!
//! The timed path reuses one `Vec<u8>` and the Kiln scalar writers.
//! `tensor_view` reads the f32 body with `Reader::raw` and does not copy it.

use std::env;
use std::time::Instant;

use kiln::{
    write_bool, write_count, write_f32, write_f32s, write_f64, write_f64s, write_i32, write_i64,
    write_i64s, write_str, Reader, DEFAULT_CAP,
};

const BASE_TS_MS: i64 = 1_704_067_200_000;
const K: [u32; 64] = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

fn rotr(x: u32, n: u32) -> u32 {
    if n == 0 {
        return x;
    }
    (x >> n) | (x << (32 - n))
}

fn sha256(data: &[u8]) -> [u8; 32] {
    let mut h = [
        0x6a09e667u32, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab,
        0x5be0cd19,
    ];
    let bit_len = (data.len() as u64) * 8;
    let mut padded = data.to_vec();
    padded.push(0x80);
    while padded.len() % 64 != 56 {
        padded.push(0);
    }
    for shift in 0..8 {
        padded.push(((bit_len >> ((7 - shift) * 8)) & 0xff) as u8);
    }
    for block in padded.chunks(64) {
        let mut w = [0u32; 64];
        for i in 0..16 {
            let o = i * 4;
            w[i] = u32::from_be_bytes([block[o], block[o + 1], block[o + 2], block[o + 3]]);
        }
        for i in 16..64 {
            let s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >> 3);
            let s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16]
                .wrapping_add(s0)
                .wrapping_add(w[i - 7])
                .wrapping_add(s1);
        }
        let mut a = h[0];
        let mut b = h[1];
        let mut c = h[2];
        let mut d = h[3];
        let mut e = h[4];
        let mut f = h[5];
        let mut g = h[6];
        let mut hh = h[7];
        for i in 0..64 {
            let s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
            let ch = (e & f) ^ ((!e) & g);
            let t1 = hh
                .wrapping_add(s1)
                .wrapping_add(ch)
                .wrapping_add(K[i])
                .wrapping_add(w[i]);
            let s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
            let maj = (a & b) ^ (a & c) ^ (b & c);
            let t2 = s0.wrapping_add(maj);
            hh = g;
            g = f;
            f = e;
            e = d.wrapping_add(t1);
            d = c;
            c = b;
            b = a;
            a = t1.wrapping_add(t2);
        }
        h[0] = h[0].wrapping_add(a);
        h[1] = h[1].wrapping_add(b);
        h[2] = h[2].wrapping_add(c);
        h[3] = h[3].wrapping_add(d);
        h[4] = h[4].wrapping_add(e);
        h[5] = h[5].wrapping_add(f);
        h[6] = h[6].wrapping_add(g);
        h[7] = h[7].wrapping_add(hh);
    }
    let mut out = [0u8; 32];
    for (i, word) in h.iter().enumerate() {
        out[i * 4..i * 4 + 4].copy_from_slice(&word.to_be_bytes());
    }
    out
}

fn normalize_mode(mode: &str) -> String {
    match mode.to_ascii_lowercase().as_str() {
        "string" | "buffer" | "bytes" => "bytes".to_string(),
        "stream" => "stream".to_string(),
        other => other.to_string(),
    }
}

fn derive_schedule_seed(base: u64, type_id: &str, n: i64, hash: &str, mode: &str, rep: u64) -> u64 {
    let mode_name = normalize_mode(mode);
    let key = format!("{base}|{type_id}|{n}|{hash}|{mode_name}|{rep}");
    let digest = sha256(key.as_bytes());
    u64::from_le_bytes(digest[0..8].try_into().unwrap())
}

fn splitmix(state: &mut u64) -> u64 {
    *state = state.wrapping_add(0x9E3779B97F4A7C15);
    let mut z = *state;
    z = (z ^ (z >> 30)).wrapping_mul(0xBF58476D1CE4E5B9);
    z = (z ^ (z >> 27)).wrapping_mul(0x94D049BB133111EB);
    z ^ (z >> 31)
}

fn fisher_yates(items: &mut [usize], mut seed: u64) {
    if items.len() < 2 {
        return;
    }
    let mut i = items.len();
    while i > 1 {
        i -= 1;
        let j = (splitmix(&mut seed) as usize) % (i + 1);
        items.swap(i, j);
    }
}

struct Rng {
    state: u64,
}

impl Rng {
    fn new(seed: u64) -> Self {
        Self {
            state: if seed == 0 { 1 } else { seed },
        }
    }
    fn next_u64(&mut self) -> u64 {
        let mut x = self.state;
        x ^= x << 13;
        x ^= x >> 7;
        x ^= x << 17;
        if x == 0 {
            x = 0x9E3779B97F4A7C15;
        }
        self.state = x;
        x
    }
    fn next_int(&mut self, lo: i64, hi: i64) -> i64 {
        if hi <= lo {
            return lo;
        }
        let span = (hi - lo + 1) as u64;
        lo + (self.next_u64() % span) as i64
    }
    fn next_f64(&mut self) -> f64 {
        (self.next_u64() >> 11) as f64 / ((1u64 << 53) as f64)
    }
    fn word(&mut self, min_l: i64, max_l: i64) -> String {
        let n = self.next_int(min_l, max_l) as usize;
        let alphabet = b"abcdefghijklmnopqrstuvwxyz";
        (0..n)
            .map(|_| alphabet[(self.next_u64() % 26) as usize] as char)
            .collect()
    }
}

fn mix_seed(seed: u64, type_id: &str, idx: i64) -> u64 {
    let mut h = seed;
    for b in type_id.bytes() {
        h = (h ^ b as u64).wrapping_mul(0x0100_0000_01B3);
    }
    h ^= (idx as u64).wrapping_mul(0x9E3779B97F4A7C15);
    if h == 0 { 1 } else { h }
}

struct Gen {
    smin: i64,
    smax: i64,
    lo: i64,
    hi: i64,
    children: i64,
    points: i64,
    tag_count: i64,
    number_type: String,
    count: i64,
    attr_count: i64,
    rows: i32,
    cols: i32,
    batch: i32,
    seq: i32,
    vocab: i32,
    hidden: i32,
    ffn: i32,
}

fn gen_default() -> Gen {
    Gen {
        smin: 3,
        smax: 16,
        lo: 0,
        hi: 1_000_000,
        children: 8,
        points: 32,
        tag_count: 2,
        number_type: "float64".into(),
        count: 32,
        attr_count: 4,
        rows: 1024,
        cols: 1024,
        batch: 4,
        seq: 256,
        vocab: 32_000,
        hidden: 256,
        ffn: 512,
    }
}

struct Message {
    f_bool: bool,
    f_int32: i32,
    f_int64: i64,
    f_float64: f64,
    f_string: String,
    f_bool_2: bool,
    f_int32_2: i32,
    f_string_2: String,
}
struct DocumentItem {
    sku: String,
    qty: i32,
    price_minor: i64,
}
struct Document {
    id: String,
    status: i32,
    region_name: String,
    version: i32,
    items: Vec<DocumentItem>,
}
struct Telemetry {
    source: String,
    ts: i64,
    tags: Vec<String>,
    values: Vec<f64>,
}
struct Strings {
    items: Vec<String>,
}
struct EventAttr {
    key: String,
    value: String,
}
struct Event {
    event_id: String,
    event_type: String,
    occurred_at: i64,
    producer: String,
    attrs: Vec<EventAttr>,
}
struct TensorMatrix {
    rows: i32,
    cols: i32,
    values: Vec<f32>,
}
struct Prompt {
    batch: i32,
    seq: i32,
    input_ids: Vec<i64>,
    attention_mask: Vec<i64>,
    position_ids: Vec<i64>,
}
struct Shard {
    vocab: i32,
    hidden: i32,
    ffn: i32,
    tok_emb: Vec<f32>,
    attn: Vec<f32>,
    ffn_weight: Vec<f32>,
    norm: Vec<f32>,
}
struct InferenceRequest {
    request_id: i64,
    model: String,
    temperature: f32,
    inputs: Prompt,
}

enum Payload {
    Messages(Vec<Message>),
    Documents(Vec<Document>),
    Telemetries(Vec<Telemetry>),
    Strings(Vec<Strings>),
    Events(Vec<Event>),
    Tensors(Vec<TensorMatrix>),
    Prompts(Vec<Prompt>),
    Shards(Vec<Shard>),
    Requests(Vec<InferenceRequest>),
}

fn f32_fill(rng: &mut Rng, count: usize, pin: bool) -> Vec<f32> {
    let mut items = Vec::with_capacity(count);
    for _ in 0..count {
        items.push(rng.next_f64() as f32);
    }
    if pin && !items.is_empty() {
        items[0] = f32::from_bits(0x8000_0000);
        if items.len() > 1 {
            items[1] = f32::from_bits(0x7fc0_0000);
        }
    }
    items
}

fn make_message(rng: &mut Rng, cfg: &Gen) -> Message {
    Message {
        f_bool: rng.next_u64() & 1 == 1,
        f_int32: rng.next_int(cfg.lo, cfg.hi) as i32,
        f_int64: rng.next_int(cfg.lo, cfg.hi),
        f_float64: rng.next_f64() * 1000.0,
        f_string: rng.word(cfg.smin, cfg.smax),
        f_bool_2: rng.next_u64() & 1 == 1,
        f_int32_2: rng.next_int(cfg.lo, cfg.hi) as i32,
        f_string_2: rng.word(cfg.smin, cfg.smax),
    }
}

fn make_document(rng: &mut Rng, cfg: &Gen) -> Document {
    let mut items = Vec::new();
    for _ in 0..cfg.children.max(0) {
        items.push(DocumentItem {
            sku: rng.word(cfg.smin, cfg.smax),
            qty: rng.next_int(1, 100) as i32,
            price_minor: rng.next_int(0, 100_000),
        });
    }
    Document {
        id: rng.word(8, 12),
        status: rng.next_int(0, 5) as i32,
        region_name: rng.word(2, 4),
        version: rng.next_int(1, 10) as i32,
        items,
    }
}

fn make_telemetry(rng: &mut Rng, cfg: &Gen) -> Telemetry {
    let tags = (0..cfg.tag_count.max(0)).map(|_| rng.word(cfg.smin, cfg.smax)).collect();
    let values = if cfg.number_type == "int64" {
        (0..cfg.points.max(0)).map(|_| rng.next_int(0, 10_000) as f64).collect()
    } else {
        (0..cfg.points.max(0)).map(|_| rng.next_f64() * 100.0).collect()
    };
    Telemetry {
        source: rng.word(cfg.smin, cfg.smax),
        ts: BASE_TS_MS + rng.next_int(0, 86_400_000),
        tags,
        values,
    }
}

fn make_strings(rng: &mut Rng, cfg: &Gen) -> Strings {
    Strings {
        items: (0..cfg.count.max(0)).map(|_| rng.word(cfg.smin, cfg.smax)).collect(),
    }
}

fn make_event(rng: &mut Rng, cfg: &Gen) -> Event {
    let mut attrs = Vec::new();
    for _ in 0..cfg.attr_count.max(0) {
        attrs.push(EventAttr {
            key: rng.word(cfg.smin, cfg.smax),
            value: rng.word(cfg.smin, cfg.smax),
        });
    }
    Event {
        event_id: rng.word(8, 12),
        event_type: rng.word(cfg.smin, cfg.smax),
        occurred_at: BASE_TS_MS + rng.next_int(0, 86_400_000),
        producer: rng.word(cfg.smin, cfg.smax),
        attrs,
    }
}

fn make_prompt(rng: &mut Rng, cfg: &Gen) -> Prompt {
    let batch = cfg.batch.max(0);
    let seq = cfg.seq.max(0);
    let mut input_ids = Vec::new();
    let mut attention_mask = Vec::new();
    let mut position_ids = Vec::new();
    let lo = (seq / 2).max(1);
    for _ in 0..batch {
        let content = rng.next_int(lo as i64, seq as i64) as i32;
        for col in 0..seq {
            if col < content {
                let hi = (cfg.vocab - 1).max(1);
                input_ids.push(rng.next_int(1, hi as i64));
                attention_mask.push(1);
            } else {
                input_ids.push(0);
                attention_mask.push(0);
            }
            position_ids.push(i64::from(col));
        }
    }
    Prompt { batch, seq, input_ids, attention_mask, position_ids }
}

fn make_payload(type_id: &str, seed: u64, n: i64, cfg: &Gen) -> Result<Payload, String> {
    let n = n.max(1);
    let stream = if type_id == "tensor_view" { "tensor" } else { type_id };
    if type_id == "tensor" || type_id == "tensor_view" {
        if cfg.rows < 0 || cfg.cols < 0 {
            return Err("tensor shape".into());
        }
        let mut rng = Rng::new(mix_seed(seed, stream, 0));
        let count = (cfg.rows as usize).saturating_mul(cfg.cols as usize);
        return Ok(Payload::Tensors(vec![TensorMatrix {
            rows: cfg.rows,
            cols: cfg.cols,
            values: f32_fill(&mut rng, count, true),
        }]));
    }
    match type_id {
        "message" => {
            let mut items = Vec::new();
            for i in 0..n {
                let mut rng = Rng::new(mix_seed(seed, type_id, i));
                items.push(make_message(&mut rng, cfg));
            }
            Ok(Payload::Messages(items))
        }
        "document" => {
            let mut items = Vec::new();
            for i in 0..n {
                let mut rng = Rng::new(mix_seed(seed, type_id, i));
                items.push(make_document(&mut rng, cfg));
            }
            Ok(Payload::Documents(items))
        }
        "telemetry" => {
            let mut items = Vec::new();
            for i in 0..n {
                let mut rng = Rng::new(mix_seed(seed, type_id, i));
                items.push(make_telemetry(&mut rng, cfg));
            }
            Ok(Payload::Telemetries(items))
        }
        "strings" => {
            let mut items = Vec::new();
            for i in 0..n {
                let mut rng = Rng::new(mix_seed(seed, type_id, i));
                items.push(make_strings(&mut rng, cfg));
            }
            Ok(Payload::Strings(items))
        }
        "event" => {
            let mut items = Vec::new();
            for i in 0..n {
                let mut rng = Rng::new(mix_seed(seed, type_id, i));
                items.push(make_event(&mut rng, cfg));
            }
            Ok(Payload::Events(items))
        }
        "prompt" => {
            let mut items = Vec::new();
            for i in 0..n {
                let mut rng = Rng::new(mix_seed(seed, type_id, i));
                items.push(make_prompt(&mut rng, cfg));
            }
            Ok(Payload::Prompts(items))
        }
        "shard" => {
            let mut items = Vec::new();
            for i in 0..n {
                let mut rng = Rng::new(mix_seed(seed, type_id, i));
                let vocab = cfg.vocab.max(0) as usize;
                let hidden = cfg.hidden.max(0) as usize;
                let ffn = cfg.ffn.max(0) as usize;
                items.push(Shard {
                    vocab: cfg.vocab.max(0),
                    hidden: cfg.hidden.max(0),
                    ffn: cfg.ffn.max(0),
                    tok_emb: f32_fill(&mut rng, vocab.saturating_mul(hidden), false),
                    attn: f32_fill(&mut rng, hidden.saturating_mul(hidden), false),
                    ffn_weight: f32_fill(&mut rng, ffn.saturating_mul(hidden), false),
                    norm: f32_fill(&mut rng, hidden, false),
                });
            }
            Ok(Payload::Shards(items))
        }
        "request" => {
            let mut items = Vec::new();
            for i in 0..n {
                let mut rng = Rng::new(mix_seed(seed, type_id, i));
                items.push(InferenceRequest {
                    request_id: rng.next_int(1, 1_000_000_000),
                    model: rng.word(cfg.smin, cfg.smax),
                    temperature: (rng.next_f64() * 2.0) as f32,
                    inputs: make_prompt(&mut rng, cfg),
                });
            }
            Ok(Payload::Requests(items))
        }
        other => Err(format!("unsupported {other}")),
    }
}

fn err(e: kiln::Error) -> String {
    e.name().to_string()
}

fn write_strs(out: &mut Vec<u8>, items: &[String]) -> Result<(), String> {
    write_count(out, items.len(), DEFAULT_CAP).map_err(err)?;
    for item in items {
        write_str(out, item, DEFAULT_CAP).map_err(err)?;
    }
    Ok(())
}

fn write_message(out: &mut Vec<u8>, value: &Message) -> Result<(), String> {
    write_bool(out, value.f_bool);
    write_i32(out, value.f_int32);
    write_i64(out, value.f_int64);
    write_f64(out, value.f_float64);
    write_str(out, &value.f_string, DEFAULT_CAP).map_err(err)?;
    write_bool(out, value.f_bool_2);
    write_i32(out, value.f_int32_2);
    write_str(out, &value.f_string_2, DEFAULT_CAP).map_err(err)?;
    Ok(())
}

fn write_document(out: &mut Vec<u8>, value: &Document) -> Result<(), String> {
    write_str(out, &value.id, DEFAULT_CAP).map_err(err)?;
    write_i32(out, value.status);
    write_str(out, &value.region_name, DEFAULT_CAP).map_err(err)?;
    write_i32(out, value.version);
    write_count(out, value.items.len(), DEFAULT_CAP).map_err(err)?;
    for item in &value.items {
        write_str(out, &item.sku, DEFAULT_CAP).map_err(err)?;
        write_i32(out, item.qty);
        write_i64(out, item.price_minor);
    }
    Ok(())
}

fn write_telemetry(out: &mut Vec<u8>, value: &Telemetry) -> Result<(), String> {
    write_str(out, &value.source, DEFAULT_CAP).map_err(err)?;
    write_i64(out, value.ts);
    write_strs(out, &value.tags)?;
    write_count(out, value.values.len(), DEFAULT_CAP).map_err(err)?;
    write_f64s(out, &value.values);
    Ok(())
}

fn write_strings_value(out: &mut Vec<u8>, value: &Strings) -> Result<(), String> {
    write_strs(out, &value.items)
}

fn write_event(out: &mut Vec<u8>, value: &Event) -> Result<(), String> {
    write_str(out, &value.event_id, DEFAULT_CAP).map_err(err)?;
    write_str(out, &value.event_type, DEFAULT_CAP).map_err(err)?;
    write_i64(out, value.occurred_at);
    write_str(out, &value.producer, DEFAULT_CAP).map_err(err)?;
    write_count(out, value.attrs.len(), DEFAULT_CAP).map_err(err)?;
    for attr in &value.attrs {
        write_str(out, &attr.key, DEFAULT_CAP).map_err(err)?;
        write_str(out, &attr.value, DEFAULT_CAP).map_err(err)?;
    }
    Ok(())
}

fn write_prompt(out: &mut Vec<u8>, value: &Prompt) -> Result<(), String> {
    write_i32(out, value.batch);
    write_i32(out, value.seq);
    write_count(out, value.input_ids.len(), DEFAULT_CAP).map_err(err)?;
    write_i64s(out, &value.input_ids);
    write_count(out, value.attention_mask.len(), DEFAULT_CAP).map_err(err)?;
    write_i64s(out, &value.attention_mask);
    write_count(out, value.position_ids.len(), DEFAULT_CAP).map_err(err)?;
    write_i64s(out, &value.position_ids);
    Ok(())
}

fn write_shard(out: &mut Vec<u8>, value: &Shard) -> Result<(), String> {
    write_i32(out, value.vocab);
    write_i32(out, value.hidden);
    write_i32(out, value.ffn);
    write_count(out, value.tok_emb.len(), DEFAULT_CAP).map_err(err)?;
    write_f32s(out, &value.tok_emb);
    write_count(out, value.attn.len(), DEFAULT_CAP).map_err(err)?;
    write_f32s(out, &value.attn);
    write_count(out, value.ffn_weight.len(), DEFAULT_CAP).map_err(err)?;
    write_f32s(out, &value.ffn_weight);
    write_count(out, value.norm.len(), DEFAULT_CAP).map_err(err)?;
    write_f32s(out, &value.norm);
    Ok(())
}

fn write_request(out: &mut Vec<u8>, value: &InferenceRequest) -> Result<(), String> {
    write_i64(out, value.request_id);
    write_str(out, &value.model, DEFAULT_CAP).map_err(err)?;
    write_f32(out, value.temperature);
    write_prompt(out, &value.inputs)
}

fn write_tensor(out: &mut Vec<u8>, value: &TensorMatrix) -> Result<(), String> {
    write_i32(out, value.rows);
    write_i32(out, value.cols);
    write_count(out, value.values.len(), DEFAULT_CAP).map_err(err)?;
    write_f32s(out, &value.values);
    Ok(())
}

fn encode_payload(out: &mut Vec<u8>, payload: &Payload) -> Result<(), String> {
    out.clear();
    match payload {
        Payload::Messages(items) => {
            if items.len() != 1 {
                write_count(out, items.len(), DEFAULT_CAP).map_err(err)?;
            }
            for item in items {
                write_message(out, item)?;
            }
        }
        Payload::Documents(items) => {
            if items.len() != 1 {
                write_count(out, items.len(), DEFAULT_CAP).map_err(err)?;
            }
            for item in items {
                write_document(out, item)?;
            }
        }
        Payload::Telemetries(items) => {
            if items.len() != 1 {
                write_count(out, items.len(), DEFAULT_CAP).map_err(err)?;
            }
            for item in items {
                write_telemetry(out, item)?;
            }
        }
        Payload::Strings(items) => {
            if items.len() != 1 {
                write_count(out, items.len(), DEFAULT_CAP).map_err(err)?;
            }
            for item in items {
                write_strings_value(out, item)?;
            }
        }
        Payload::Events(items) => {
            if items.len() != 1 {
                write_count(out, items.len(), DEFAULT_CAP).map_err(err)?;
            }
            for item in items {
                write_event(out, item)?;
            }
        }
        Payload::Tensors(items) => {
            if items.len() != 1 {
                write_count(out, items.len(), DEFAULT_CAP).map_err(err)?;
            }
            for item in items {
                write_tensor(out, item)?;
            }
        }
        Payload::Prompts(items) => {
            if items.len() != 1 {
                write_count(out, items.len(), DEFAULT_CAP).map_err(err)?;
            }
            for item in items {
                write_prompt(out, item)?;
            }
        }
        Payload::Shards(items) => {
            if items.len() != 1 {
                write_count(out, items.len(), DEFAULT_CAP).map_err(err)?;
            }
            for item in items {
                write_shard(out, item)?;
            }
        }
        Payload::Requests(items) => {
            if items.len() != 1 {
                write_count(out, items.len(), DEFAULT_CAP).map_err(err)?;
            }
            for item in items {
                write_request(out, item)?;
            }
        }
    }
    Ok(())
}

fn read_strs(reader: &mut Reader<'_>) -> Result<Vec<String>, String> {
    let n = reader.list_count(4).map_err(err)? as usize;
    let mut items = Vec::with_capacity(n);
    for _ in 0..n {
        items.push(reader.string_owned().map_err(err)?);
    }
    Ok(items)
}

fn f32s_eq(left: &[f32], right: &[f32]) -> bool {
    left.len() == right.len()
        && left.iter().zip(right).all(|(a, b)| a.to_bits() == b.to_bits())
}

fn payload_matches(expected: &Payload, bytes: &[u8], borrowed: bool) -> Result<bool, String> {
    let mut reader = Reader::new(bytes);
    let ok = match expected {
        Payload::Messages(items) => {
            let n = if items.len() == 1 { 1 } else { reader.list_count(1).map_err(err)? as usize };
            if n != items.len() {
                return Ok(false);
            }
            for item in items {
                if reader.bool().map_err(err)? != item.f_bool
                    || reader.i32().map_err(err)? != item.f_int32
                    || reader.i64().map_err(err)? != item.f_int64
                    || reader.f64().map_err(err)?.to_bits() != item.f_float64.to_bits()
                    || reader.string().map_err(err)? != item.f_string
                    || reader.bool().map_err(err)? != item.f_bool_2
                    || reader.i32().map_err(err)? != item.f_int32_2
                    || reader.string().map_err(err)? != item.f_string_2
                {
                    return Ok(false);
                }
            }
            true
        }
        Payload::Documents(items) => {
            let n = if items.len() == 1 { 1 } else { reader.list_count(1).map_err(err)? as usize };
            if n != items.len() { return Ok(false); }
            for item in items {
                if reader.string().map_err(err)? != item.id
                    || reader.i32().map_err(err)? != item.status
                    || reader.string().map_err(err)? != item.region_name
                    || reader.i32().map_err(err)? != item.version
                {
                    return Ok(false);
                }
                let count = reader.list_count(4).map_err(err)? as usize;
                if count != item.items.len() { return Ok(false); }
                for child in &item.items {
                    if reader.string().map_err(err)? != child.sku
                        || reader.i32().map_err(err)? != child.qty
                        || reader.i64().map_err(err)? != child.price_minor
                    {
                        return Ok(false);
                    }
                }
            }
            true
        }
        Payload::Telemetries(items) => {
            let n = if items.len() == 1 { 1 } else { reader.list_count(1).map_err(err)? as usize };
            if n != items.len() { return Ok(false); }
            for item in items {
                if reader.string().map_err(err)? != item.source || reader.i64().map_err(err)? != item.ts {
                    return Ok(false);
                }
                if read_strs(&mut reader)? != item.tags { return Ok(false); }
                let count = reader.list_count(8).map_err(err)?;
                let got = reader.f64_vec(count).map_err(err)?;
                if got.len() != item.values.len() || got.iter().zip(&item.values).any(|(a, b)| a.to_bits() != b.to_bits()) {
                    return Ok(false);
                }
            }
            true
        }
        Payload::Strings(items) => {
            let n = if items.len() == 1 { 1 } else { reader.list_count(1).map_err(err)? as usize };
            if n != items.len() { return Ok(false); }
            for item in items {
                if read_strs(&mut reader)? != item.items { return Ok(false); }
            }
            true
        }
        Payload::Events(items) => {
            let n = if items.len() == 1 { 1 } else { reader.list_count(1).map_err(err)? as usize };
            if n != items.len() { return Ok(false); }
            for item in items {
                if reader.string().map_err(err)? != item.event_id
                    || reader.string().map_err(err)? != item.event_type
                    || reader.i64().map_err(err)? != item.occurred_at
                    || reader.string().map_err(err)? != item.producer
                {
                    return Ok(false);
                }
                let count = reader.list_count(4).map_err(err)? as usize;
                if count != item.attrs.len() { return Ok(false); }
                for attr in &item.attrs {
                    if reader.string().map_err(err)? != attr.key || reader.string().map_err(err)? != attr.value {
                        return Ok(false);
                    }
                }
            }
            true
        }
        Payload::Tensors(items) => {
            let n = if items.len() == 1 { 1 } else { reader.list_count(1).map_err(err)? as usize };
            if n != items.len() { return Ok(false); }
            for item in items {
                if reader.i32().map_err(err)? != item.rows || reader.i32().map_err(err)? != item.cols {
                    return Ok(false);
                }
                let count = reader.list_count(4).map_err(err)?;
                if borrowed {
                    let raw = reader.raw(count as usize * 4).map_err(err)?;
                    if raw.len() != item.values.len() * 4 { return Ok(false); }
                    for (i, value) in item.values.iter().enumerate() {
                        let bits = u32::from_le_bytes(raw[i * 4..i * 4 + 4].try_into().unwrap());
                        if bits != value.to_bits() { return Ok(false); }
                    }
                } else {
                    let got = reader.f32_vec(count).map_err(err)?;
                    if !f32s_eq(&got, &item.values) { return Ok(false); }
                }
            }
            true
        }
        Payload::Prompts(items) => {
            let n = if items.len() == 1 { 1 } else { reader.list_count(1).map_err(err)? as usize };
            if n != items.len() { return Ok(false); }
            for item in items {
                if reader.i32().map_err(err)? != item.batch || reader.i32().map_err(err)? != item.seq {
                    return Ok(false);
                }
                for expected in [&item.input_ids, &item.attention_mask, &item.position_ids] {
                    let count = reader.list_count(8).map_err(err)?;
                    let got = reader.i64_vec(count).map_err(err)?;
                    if &got != expected { return Ok(false); }
                }
            }
            true
        }
        Payload::Shards(items) => {
            let n = if items.len() == 1 { 1 } else { reader.list_count(1).map_err(err)? as usize };
            if n != items.len() { return Ok(false); }
            for item in items {
                if reader.i32().map_err(err)? != item.vocab
                    || reader.i32().map_err(err)? != item.hidden
                    || reader.i32().map_err(err)? != item.ffn
                {
                    return Ok(false);
                }
                for expected in [&item.tok_emb, &item.attn, &item.ffn_weight, &item.norm] {
                    let count = reader.list_count(4).map_err(err)?;
                    let got = reader.f32_vec(count).map_err(err)?;
                    if !f32s_eq(&got, expected) { return Ok(false); }
                }
            }
            true
        }
        Payload::Requests(items) => {
            let n = if items.len() == 1 { 1 } else { reader.list_count(1).map_err(err)? as usize };
            if n != items.len() { return Ok(false); }
            for item in items {
                if reader.i64().map_err(err)? != item.request_id
                    || reader.string().map_err(err)? != item.model
                    || reader.f32().map_err(err)?.to_bits() != item.temperature.to_bits()
                {
                    return Ok(false);
                }
                if reader.i32().map_err(err)? != item.inputs.batch || reader.i32().map_err(err)? != item.inputs.seq {
                    return Ok(false);
                }
                for expected in [&item.inputs.input_ids, &item.inputs.attention_mask, &item.inputs.position_ids] {
                    let count = reader.list_count(8).map_err(err)?;
                    let got = reader.i64_vec(count).map_err(err)?;
                    if &got != expected { return Ok(false); }
                }
            }
            true
        }
    };
    reader.finish().map_err(err)?;
    Ok(ok)
}

fn supports(type_id: &str) -> bool {
    matches!(
        type_id,
        "message" | "document" | "telemetry" | "strings" | "event" | "tensor" | "tensor_view" | "prompt" | "shard" | "request"
    )
}

fn json_get<'a>(value: &'a kiln::json::Json, key: &str) -> Option<&'a kiln::json::Json> {
    value.get(key)
}

fn json_i64(value: &kiln::json::Json, default: i64) -> i64 {
    value.as_i64().or_else(|| value.as_f64().map(|n| n as i64)).unwrap_or(default)
}

fn apply_cfg(tc: &kiln::json::Json) -> Gen {
    let mut cfg = gen_default();
    if let Some(span) = tc.get("string_len") {
        cfg.smin = json_i64(&span["min"], cfg.smin);
        cfg.smax = json_i64(&span["max"], cfg.smax);
    }
    if let Some(span) = tc.get("int_range") {
        cfg.lo = json_i64(&span["min"], cfg.lo);
        cfg.hi = json_i64(&span["max"], cfg.hi);
    }
    cfg.children = json_i64(tc.get("children").unwrap_or(&kiln::json::Json::Null), cfg.children);
    cfg.points = json_i64(tc.get("points").unwrap_or(&kiln::json::Json::Null), cfg.points);
    cfg.tag_count = json_i64(tc.get("tag_count").unwrap_or(&kiln::json::Json::Null), cfg.tag_count);
    cfg.count = json_i64(tc.get("count").unwrap_or(&kiln::json::Json::Null), cfg.count);
    cfg.attr_count = json_i64(tc.get("attr_count").unwrap_or(&kiln::json::Json::Null), cfg.attr_count);
    if let Some(text) = tc.get("number_type").and_then(|v| v.as_str()) {
        cfg.number_type = text.to_string();
    }
    cfg.rows = json_i64(tc.get("rows").unwrap_or(&kiln::json::Json::Null), cfg.rows as i64) as i32;
    cfg.cols = json_i64(tc.get("cols").unwrap_or(&kiln::json::Json::Null), cfg.cols as i64) as i32;
    cfg.batch = json_i64(tc.get("batch").unwrap_or(&kiln::json::Json::Null), cfg.batch as i64) as i32;
    cfg.seq = json_i64(tc.get("seq").unwrap_or(&kiln::json::Json::Null), cfg.seq as i64) as i32;
    cfg.vocab = json_i64(tc.get("vocab").unwrap_or(&kiln::json::Json::Null), cfg.vocab as i64) as i32;
    cfg.hidden = json_i64(tc.get("hidden").unwrap_or(&kiln::json::Json::Null), cfg.hidden as i64) as i32;
    cfg.ffn = json_i64(tc.get("ffn").unwrap_or(&kiln::json::Json::Null), cfg.ffn as i64) as i32;
    cfg
}

struct Cell {
    type_id: String,
    hash: String,
    count: i64,
    payload: Payload,
    borrowed: bool,
}

fn load_cells(text: &str, seed: u64, data_filter: &str) -> Result<(Vec<Cell>, Vec<String>, bool), String> {
    let root = kiln::json::Json::parse(text).map_err(|e| e)?;
    let mut modes = Vec::new();
    if let Some(arr) = root.get("execution").and_then(|v| v.get("io_modes")).and_then(|v| v.as_array()) {
        for item in arr {
            if let Some(text) = item.as_str() {
                modes.push(text.to_string());
            }
        }
    }
    if modes.is_empty() {
        modes.push("bytes".into());
    }
    let compress = root
        .get("compression")
        .and_then(|v| v.get("mode"))
        .and_then(|v| v.as_str())
        == Some("size_only");
    let cells_json = root.get("cells").and_then(|v| v.as_array()).ok_or("cells")?;
    let mut cells = Vec::new();
    for cell in cells_json {
        let type_id = cell.get("type_id").and_then(|v| v.as_str()).unwrap_or("").to_string();
        if !supports(&type_id) {
            continue;
        }
        if !data_filter.is_empty() && !type_id.contains(data_filter) {
            continue;
        }
        let count = json_i64(cell.get("data_type_instance_count").unwrap_or(&kiln::json::Json::Null), 1);
        let hash = cell.get("type_config_hash").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let cfg = apply_cfg(cell.get("type_config").unwrap_or(&kiln::json::Json::Null));
        let payload = make_payload(&type_id, seed, count, &cfg)?;
        cells.push(Cell {
            borrowed: type_id == "tensor_view",
            type_id,
            hash,
            count,
            payload,
        });
    }
    Ok((cells, modes, compress))
}

fn fmt_f6(n: f64) -> String {
    if !n.is_finite() || n < 0.0 {
        return "0.000000".into();
    }
    let scaled = (n * 1_000_000.0 + 0.5) as u64;
    format!("{}.{:06}", scaled / 1_000_000, scaled % 1_000_000)
}

fn self_test() {
    let digest = sha256(b"");
    assert_eq!(digest[0], 0xe3);
    assert_eq!(digest[31], 0x55);
    let seed = derive_schedule_seed(42, "message", 1, "abc", "bytes", 0);
    assert_eq!(seed, 15_992_650_003_647_724_414);
    let mut names = [0usize, 1, 2];
    fisher_yates(&mut names, seed);
    assert_eq!(names, [2, 1, 0]);
    let cfg = gen_default();
    let payload = make_payload("message", 42, 2, &cfg).unwrap();
    let mut buf = Vec::new();
    encode_payload(&mut buf, &payload).unwrap();
    assert!(payload_matches(&payload, &buf, false).unwrap());
    println!("rattle self-test ok {}", kiln::VERSION);
}

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    if args.first().map(|s| s.as_str()) == Some("--self-test") {
        self_test();
        return;
    }
    if args.len() < 3 {
        eprintln!("usage: serializer-benchmark-rattle REPS CSV RESOLVED [SER] [DATA] [SEED] [STRATEGY]");
        std::process::exit(2);
    }
    let reps: u64 = args[0].parse().expect("reps");
    let csv_path = &args[1];
    let resolved = std::fs::read_to_string(&args[2]).expect("resolved json");
    let ser_filter = args.get(3).map(|s| s.as_str()).unwrap_or("");
    let data_filter = args.get(4).map(|s| s.as_str()).unwrap_or("");
    let seed: u64 = args.get(5).and_then(|s| s.parse().ok()).unwrap_or(42);
    let strategy = args.get(6).map(|s| s.as_str()).unwrap_or("block_shuffle");
    let header = "Language,StringOrStream,TestDataName,Repetitions,RepetitionIndex,SerializerName,SerializerVersion,TimeSer,TimeDeser,Size,TimeSerAndDeser,OpPerSecSer,OpPerSecDeser,OpPerSecSerAndDeser,MemoryPeakBytes,FidelityScore,NativeKind,StreamMode,DataTypeInstanceCount,TypeConfigHash,RunOrder,SchedulePosition,SizeGzip,SizeZstd\n";
    if !ser_filter.is_empty() && !ser_filter.contains("gld-kiln") && !"gld-kiln".contains(ser_filter) {
        std::fs::write(csv_path, header).expect("csv");
        return;
    }
    let (cells, modes, _compress) = load_cells(&resolved, seed, data_filter).expect("cells");
    eprintln!(
        "[PROGRESS] Rattle: 1 serializer, {} cells, {reps} reps, schedule={strategy} seed={seed}",
        cells.len()
    );
    let mut csv = String::from(header);
    let mut errors = String::from("TestDataName,SerializerName,StringOrStream,Repetition,ErrorText\n");
    let mut error_rows = 0u64;
    let mut buf = Vec::new();
    let mut run_order = 0u64;
    let mut sink = 0u64;
    for cell in &cells {
        eprintln!("[PROGRESS] Cell {} N={}", cell.type_id, cell.count);
        let mut failed = false;
        for mode in &modes {
            for rep in 0..reps {
                if failed {
                    break;
                }
                let mut order = [0usize];
                if strategy != "none" {
                    let schedule_seed = derive_schedule_seed(seed, &cell.type_id, cell.count, &cell.hash, mode, rep);
                    fisher_yates(&mut order, schedule_seed);
                }
                let t0 = Instant::now();
                if let Err(text) = encode_payload(&mut buf, &cell.payload) {
                    errors.push_str(&format!("{},gld-kiln,{mode},{rep},{text}\n", cell.type_id));
                    error_rows += 1;
                    failed = true;
                    break;
                }
                let ser_ns = t0.elapsed().as_nanos() as u64;
                let t1 = Instant::now();
                let matched = payload_matches(&cell.payload, &buf, cell.borrowed);
                let de_ns = t1.elapsed().as_nanos() as u64;
                sink = sink.wrapping_add(buf.len() as u64);
                match matched {
                    Ok(true) => {
                        let total = ser_ns + de_ns;
                        let ops_ser = if ser_ns == 0 { 0.0 } else { 1e9 / ser_ns as f64 };
                        let ops_de = if de_ns == 0 { 0.0 } else { 1e9 / de_ns as f64 };
                        let ops_both = if total == 0 { 0.0 } else { 1e9 / total as f64 };
                        csv.push_str(&format!(
                            "rattle,{mode},{},{reps},{rep},gld-kiln,{},{ser_ns},{de_ns},{},{total},{},{},{},0,1.0,message,adapted,{},{},{run_order},0,,\n",
                            cell.type_id,
                            kiln::VERSION,
                            buf.len(),
                            fmt_f6(ops_ser),
                            fmt_f6(ops_de),
                            fmt_f6(ops_both),
                            cell.count,
                            cell.hash,
                        ));
                        run_order += 1;
                    }
                    Ok(false) => {
                        errors.push_str(&format!("{},gld-kiln,{mode},{rep},fidelity\n", cell.type_id));
                        error_rows += 1;
                        failed = true;
                    }
                    Err(text) => {
                        errors.push_str(&format!("{},gld-kiln,{mode},{rep},{text}\n", cell.type_id));
                        error_rows += 1;
                        failed = true;
                    }
                }
            }
        }
    }
    std::fs::write(csv_path, csv).expect("csv");
    if error_rows > 0 {
        let err_path = if let Some(stem) = csv_path.strip_suffix(".csv") {
            format!("{stem}.errors.csv")
        } else {
            format!("{csv_path}.errors.csv")
        };
        std::fs::write(&err_path, errors).ok();
        eprintln!("[ERROR] {error_rows} fidelity failure(s)");
        std::process::exit(1);
    }
    eprintln!("[PROGRESS] Complete. Results: {csv_path} sink={sink}");
}
