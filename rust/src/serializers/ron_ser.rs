//! RON via the `ron` crate.
//!
//! `to_writer` is `fmt::Write`. The io pair is `Options::to_io_writer` and `from_reader`.

use crate::data::Fixture;
use anyhow::Result;
use std::io::{Read, Write};

use super::{counted_write, ver, BenchSerializer, StreamMode};

#[derive(Default)]
pub struct RonSer;

impl BenchSerializer for RonSer {
    fn name(&self) -> &'static str {
        "ron"
    }
    fn version(&self) -> &'static str {
        ver("ron")
    }
    fn stream_mode(&self) -> StreamMode {
        StreamMode::Native
    }
    fn prepare(&mut self, _: &Fixture) -> Result<()> {
        Ok(())
    }
    fn serialize_into(&mut self, fixture: &Fixture, out: &mut Vec<u8>) -> Result<()> {
        ron::Options::default().to_io_writer(&mut *out, fixture)?;
        Ok(())
    }
    fn deserialize_bytes(&mut self, data: &[u8]) -> Result<Fixture> {
        Ok(ron::de::from_bytes(data)?)
    }
    fn serialize_stream(&mut self, fixture: &Fixture, w: &mut dyn Write) -> Result<usize> {
        counted_write(w, |out| {
            ron::Options::default().to_io_writer(out, fixture)?;
            Ok(())
        })
    }
    fn deserialize_stream(&mut self, r: &mut dyn Read) -> Result<Fixture> {
        Ok(ron::de::from_reader(r)?)
    }
}
