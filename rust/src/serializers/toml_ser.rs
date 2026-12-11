//! TOML via the `toml` crate.
//!
//! Encode is `to_string` (no `to_writer`). Stream stays the adapted bytes path.

use crate::data::Fixture;
use anyhow::Result;

use super::{ver, BenchSerializer};

#[derive(Default)]
pub struct TomlSer;

impl BenchSerializer for TomlSer {
    fn name(&self) -> &'static str {
        "toml"
    }
    fn version(&self) -> &'static str {
        ver("toml")
    }
    fn prepare(&mut self, _: &Fixture) -> Result<()> {
        Ok(())
    }
    fn serialize_into(&mut self, fixture: &Fixture, out: &mut Vec<u8>) -> Result<()> {
        let text = toml::to_string(fixture)?;
        out.extend_from_slice(text.as_bytes());
        Ok(())
    }
    fn deserialize_bytes(&mut self, data: &[u8]) -> Result<Fixture> {
        let text = std::str::from_utf8(data)?;
        Ok(toml::from_str(text)?)
    }
}
