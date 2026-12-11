#![allow(unsafe_code, dead_code, non_snake_case)]
use std::cell::{Cell, RefCell};
use std::collections::HashSet;
use std::fmt;
use std::hash::Hash;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct NodeRef { pub index: u32 }

pub use crate::event_frozen_packed_graph_core::*;

// ── EventAttrValues ──────────────────────────────────────────────────────────
pub struct EventAttrValues {
    pub key: Option<String>,
    pub value: Option<String>,
}

// ── EventValues ──────────────────────────────────────────────────────────
pub struct EventValues {
    pub event_id: Option<String>,
    pub event_type: Option<String>,
    pub occurred_at: Option<i64>,
    pub producer: Option<String>,
    pub attrs: Vec<NodeRef>,
    pub(crate) _has_attrs: bool,
}

pub trait EventAttrArena {
    const EVENTATTR_TYPE_ID: u64;
    fn arena_of_event_attr(&self) -> &RefCell<Vec<EventAttrValues>>;
}

pub trait EventArena {
    const EVENT_TYPE_ID: u64;
    fn arena_of_event(&self) -> &RefCell<Vec<EventValues>>;
}

// ── EventFrozenPackedGraphGraph ─────────────────────────────────────────────────────────────────────
pub trait EventFrozenPackedGraphGraph: EventAttrArena + EventArena {
    fn new_event_attr(&self, key: Option<&str>, value: Option<&str>) -> EventAttr<'_, Self> where Self: Sized {
        let _values = EventAttrValues {
                key: key.map(str::to_owned),
                value: value.map(str::to_owned),
        };
        let index = {
            let mut _arena = self.arena_of_event_attr().borrow_mut();
            let idx = _arena.len() as u32;
            _arena.push(_values);
            idx
        };
        EventAttr { index: index, graph: self }
    }
    fn new_event_attr_defaulted(&self) -> EventAttr<'_, Self> where Self: Sized {
        self.new_event_attr(None, None)
    }
    fn new_event(&self, event_id: Option<&str>, event_type: Option<&str>, occurred_at: Option<i64>, producer: Option<&str>, attrs: &[EventAttr<'_, Self>]) -> Event<'_, Self> where Self: Sized {
        let _values = EventValues {
                _has_attrs: true,
                event_id: event_id.map(str::to_owned),
                event_type: event_type.map(str::to_owned),
                occurred_at: occurred_at,
                producer: producer.map(str::to_owned),
                attrs: attrs.iter().filter(|h| std::ptr::eq(h.graph as *const Self, self as *const Self)).map(|h| NodeRef { index: h.index }).collect(),
        };
        let index = {
            let mut _arena = self.arena_of_event().borrow_mut();
            let idx = _arena.len() as u32;
            _arena.push(_values);
            idx
        };
        Event { index: index, graph: self }
    }
    fn new_event_defaulted(&self) -> Event<'_, Self> where Self: Sized {
        let _n = self.new_event(None, None, None, None, &[]);
        _n.clear_attrs();
        _n
    }
}
impl<T: EventAttrArena + EventArena> EventFrozenPackedGraphGraph for T {}

// ── EventAttr handle ────────────────────────────────────────────────────────
pub struct EventAttr<'arena, G: EventFrozenPackedGraphGraph> {
    pub(crate) index: u32,
    pub(crate) graph: &'arena G,
}

impl<'arena, G: EventFrozenPackedGraphGraph> Clone for EventAttr<'arena, G> {
    fn clone(&self) -> Self { EventAttr { index: self.index, graph: self.graph } }
}
impl<'arena, G: EventFrozenPackedGraphGraph> Copy for EventAttr<'arena, G> {}

impl<'arena, G: EventFrozenPackedGraphGraph> EventAttr<'arena, G> {
    pub fn key(&self) -> Option<String> {
        self.graph.arena_of_event_attr().borrow()[self.index as usize].key.clone()
    }
    pub fn set_key(&self, v: Option<&str>) {
        self.graph.arena_of_event_attr().borrow_mut()[self.index as usize].key = v.map(str::to_owned);
    }
    pub fn value(&self) -> Option<String> {
        self.graph.arena_of_event_attr().borrow()[self.index as usize].value.clone()
    }
    pub fn set_value(&self, v: Option<&str>) {
        self.graph.arena_of_event_attr().borrow_mut()[self.index as usize].value = v.map(str::to_owned);
    }

    fn _id(&self) -> (u64, usize, usize) {
        (G::EVENTATTR_TYPE_ID, self.graph as *const G as usize, self.index as usize)
    }

    fn _hash_with<H: std::hash::Hasher>(&self, state: &mut H, visited: &mut HashSet<(u64, usize, usize)>) {
        if !visited.insert(self._id()) { return; }
        self.key().hash(state);
        self.value().hash(state);
    }

    fn _fmt_with(&self, f: &mut fmt::Formatter<'_>, visited: &mut HashSet<(u64, usize, usize)>) -> fmt::Result {
        if !visited.insert(self._id()) {
            return write!(f, "EventAttr@{}", self.index);
        }
        write!(f, "EventAttr@{} {{ ", self.index)?;
        write!(f, "key: {:?}, ", self.key())?;
        write!(f, "value: {:?}", self.value())?;
        write!(f, " }}")
    }

    fn _cycle_eq<B: EventFrozenPackedGraphGraph>(&self, other: &EventAttr<'_, B>,
        visited: &mut HashSet<((u64, usize, usize), (u64, usize, usize))>) -> bool {
        let pair = (self._id(), other._id());
        if visited.contains(&pair) { return true; }
        visited.insert(pair);
        if self.key() != other.key() { return false; }
        if self.value() != other.value() { return false; }
        true
    }
}

impl<'a, 'b, A: EventFrozenPackedGraphGraph, B: EventFrozenPackedGraphGraph> PartialEq<EventAttr<'b, B>> for EventAttr<'a, A> {
    fn eq(&self, other: &EventAttr<'b, B>) -> bool {
        let mut v = HashSet::new(); self._cycle_eq(other, &mut v)
    }
}
impl<'arena, G: EventFrozenPackedGraphGraph> Eq for EventAttr<'arena, G> {}

impl<'arena, G: EventFrozenPackedGraphGraph> std::hash::Hash for EventAttr<'arena, G> {
    fn hash<H: std::hash::Hasher>(&self, state: &mut H) {
        let mut v = HashSet::new(); self._hash_with(state, &mut v);
    }
}

impl<'arena, G: EventFrozenPackedGraphGraph> fmt::Display for EventAttr<'arena, G> {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let mut v = HashSet::new(); self._fmt_with(f, &mut v)
    }
}

// ── Event handle ────────────────────────────────────────────────────────
pub struct Event<'arena, G: EventFrozenPackedGraphGraph> {
    pub(crate) index: u32,
    pub(crate) graph: &'arena G,
}

impl<'arena, G: EventFrozenPackedGraphGraph> Clone for Event<'arena, G> {
    fn clone(&self) -> Self { Event { index: self.index, graph: self.graph } }
}
impl<'arena, G: EventFrozenPackedGraphGraph> Copy for Event<'arena, G> {}

impl<'arena, G: EventFrozenPackedGraphGraph> Event<'arena, G> {
    pub fn event_id(&self) -> Option<String> {
        self.graph.arena_of_event().borrow()[self.index as usize].event_id.clone()
    }
    pub fn set_event_id(&self, v: Option<&str>) {
        self.graph.arena_of_event().borrow_mut()[self.index as usize].event_id = v.map(str::to_owned);
    }
    pub fn event_type(&self) -> Option<String> {
        self.graph.arena_of_event().borrow()[self.index as usize].event_type.clone()
    }
    pub fn set_event_type(&self, v: Option<&str>) {
        self.graph.arena_of_event().borrow_mut()[self.index as usize].event_type = v.map(str::to_owned);
    }
    pub fn occurred_at(&self) -> Option<i64> {
        self.graph.arena_of_event().borrow()[self.index as usize].occurred_at
    }
    pub fn set_occurred_at(&self, v: Option<i64>) {
        self.graph.arena_of_event().borrow_mut()[self.index as usize].occurred_at = v;
    }
    pub fn producer(&self) -> Option<String> {
        self.graph.arena_of_event().borrow()[self.index as usize].producer.clone()
    }
    pub fn set_producer(&self, v: Option<&str>) {
        self.graph.arena_of_event().borrow_mut()[self.index as usize].producer = v.map(str::to_owned);
    }
    pub fn attrs(&self) -> Vec<EventAttr<'arena, G>> {
        let nrs: Vec<_> = {
            let arena = self.graph.arena_of_event().borrow();
            match arena.get(self.index as usize) {
                Some(v) => v.attrs.clone(),
                _ => return vec![],
            }
        };
        nrs.into_iter().map(|nr| EventAttr { index: nr.index, graph: self.graph }).collect()
    }
    pub fn set_attrs(&self, vs: &[EventAttr<'_, G>]) {
        self.graph.arena_of_event().borrow_mut()[self.index as usize]._has_attrs = true;
        let nrs = vs.iter()
            .filter(|h| std::ptr::eq(h.graph as *const G, self.graph as *const G))
            .map(|h| NodeRef { index: h.index }).collect();
        self.graph.arena_of_event().borrow_mut()[self.index as usize].attrs = nrs;
    }
    pub fn push_attrs(&self, v: EventAttr<'_, G>) {
        self.graph.arena_of_event().borrow_mut()[self.index as usize]._has_attrs = true;
        if std::ptr::eq(v.graph as *const G, self.graph as *const G) {
            let nr = NodeRef { index: v.index };
            self.graph.arena_of_event().borrow_mut()[self.index as usize].attrs.push(nr);
        }
    }
    /// Whether the optional array is PRESENT (it may still be empty).
    pub fn has_attrs(&self) -> bool {
        let _r = self.graph.arena_of_event().borrow();
        _r[self.index as usize]._has_attrs || !_r[self.index as usize].attrs.is_empty()
    }
    /// Make the optional array present, as it is (an empty one: present and empty).
    pub fn mark_attrs_present(&self) {
        self.graph.arena_of_event().borrow_mut()[self.index as usize]._has_attrs = true;
    }
    /// Make the optional array absent.
    pub fn clear_attrs(&self) {
        let mut _r = self.graph.arena_of_event().borrow_mut();
        _r[self.index as usize].attrs.clear();
        _r[self.index as usize]._has_attrs = false;
    }

    fn _id(&self) -> (u64, usize, usize) {
        (G::EVENT_TYPE_ID, self.graph as *const G as usize, self.index as usize)
    }

    fn _hash_with<H: std::hash::Hasher>(&self, state: &mut H, visited: &mut HashSet<(u64, usize, usize)>) {
        if !visited.insert(self._id()) { return; }
        self.event_id().hash(state);
        self.event_type().hash(state);
        self.occurred_at().hash(state);
        self.producer().hash(state);
        for v in &self.attrs() { v._hash_with(state, visited); }
    }

    fn _fmt_with(&self, f: &mut fmt::Formatter<'_>, visited: &mut HashSet<(u64, usize, usize)>) -> fmt::Result {
        if !visited.insert(self._id()) {
            return write!(f, "Event@{}", self.index);
        }
        write!(f, "Event@{} {{ ", self.index)?;
        write!(f, "event_id: {:?}, ", self.event_id())?;
        write!(f, "event_type: {:?}, ", self.event_type())?;
        write!(f, "occurred_at: {:?}, ", self.occurred_at())?;
        write!(f, "producer: {:?}, ", self.producer())?;
        write!(f, "attrs: [")?;
        { let _items = self.attrs(); for (_i, _v) in _items.iter().enumerate() {
            if _i > 0 { write!(f, ", ")?; } _v._fmt_with(f, visited)?;
        } }
        write!(f, "]")?;
        write!(f, " }}")
    }

    fn _cycle_eq<B: EventFrozenPackedGraphGraph>(&self, other: &Event<'_, B>,
        visited: &mut HashSet<((u64, usize, usize), (u64, usize, usize))>) -> bool {
        let pair = (self._id(), other._id());
        if visited.contains(&pair) { return true; }
        visited.insert(pair);
        if self.event_id() != other.event_id() { return false; }
        if self.event_type() != other.event_type() { return false; }
        if self.occurred_at() != other.occurred_at() { return false; }
        if self.producer() != other.producer() { return false; }
        { let sa = self.attrs(); let sb = other.attrs();
          if sa.len() != sb.len() { return false; }
          if !sa.iter().zip(sb.iter()).all(|(a, b)| a._cycle_eq(b, visited)) { return false; } }
        true
    }
}

impl<'a, 'b, A: EventFrozenPackedGraphGraph, B: EventFrozenPackedGraphGraph> PartialEq<Event<'b, B>> for Event<'a, A> {
    fn eq(&self, other: &Event<'b, B>) -> bool {
        let mut v = HashSet::new(); self._cycle_eq(other, &mut v)
    }
}
impl<'arena, G: EventFrozenPackedGraphGraph> Eq for Event<'arena, G> {}

impl<'arena, G: EventFrozenPackedGraphGraph> std::hash::Hash for Event<'arena, G> {
    fn hash<H: std::hash::Hasher>(&self, state: &mut H) {
        let mut v = HashSet::new(); self._hash_with(state, &mut v);
    }
}

impl<'arena, G: EventFrozenPackedGraphGraph> fmt::Display for Event<'arena, G> {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let mut v = HashSet::new(); self._fmt_with(f, &mut v)
    }
}

// ── EventFrozenPackedGraphArena<const ID: u64> ─────────────────────────────────────────────────────
pub struct EventFrozenPackedGraphArena<const ID: u64> {
    arena_of_event_attr: RefCell<Vec<EventAttrValues>>,
    arena_of_event: RefCell<Vec<EventValues>>,
    root: Cell<Option<NodeRef>>,
}

impl<const ID: u64> EventAttrArena for EventFrozenPackedGraphArena<ID> {
    const EVENTATTR_TYPE_ID: u64 = ID * 100 + 0;
    fn arena_of_event_attr(&self) -> &RefCell<Vec<EventAttrValues>> {
        &self.arena_of_event_attr
    }
}

impl<const ID: u64> EventArena for EventFrozenPackedGraphArena<ID> {
    const EVENT_TYPE_ID: u64 = ID * 100 + 1;
    fn arena_of_event(&self) -> &RefCell<Vec<EventValues>> {
        &self.arena_of_event
    }
}

impl<const ID: u64> EventFrozenPackedGraphArena<ID> {
    pub fn new() -> Self {
        EventFrozenPackedGraphArena {
            arena_of_event_attr: RefCell::new(Vec::new()),
            arena_of_event: RefCell::new(Vec::new()),
            root: Cell::new(None),
        }
    }

    pub fn get_root(&self) -> Option<Event<'_, Self>> {
        self.root.get().and_then(|nr| {
            let a = self.arena_of_event().borrow();
            a.get(nr.index as usize)
                .map(|_| Event { index: nr.index, graph: self })
        })
    }

    pub fn set_root(&self, node: Option<Event<'_, Self>>) {
        self.root.set(node.map(|h| NodeRef { index: h.index }));
    }
}

impl<const ID: u64> Default for EventFrozenPackedGraphArena<ID> {
    fn default() -> Self { Self::new() }
}


// ── Serde: use dagr_runtime ─────────────────────────────────────────────────
use crate::dagr_runtime::{DagrBuilder, NodeStoreRef, CycleId, DagrError};
use crate::dagr_runtime;

fn _store_prim_array(offsets: &[Option<usize>], content_cursor: usize, b: &mut DagrBuilder) -> usize {
    // Value refs (utf8/data/nested arrays): inline just before the table -> UNSIGNED slots (spec §4.5).
    let mut width_code = 0usize;
    for opt in offsets {
        if let Some(off) = opt {
            let rel = (content_cursor - *off + 1) as u64;
            let wc = if rel <= u8::MAX as u64 { 0 } else if rel <= u16::MAX as u64 { 1 } else if rel <= u32::MAX as u64 { 2 } else { 3 };
            if wc > width_code { width_code = wc; }
        }
    }
    for opt in offsets.iter() {
        match opt {
            Some(off) => { let rel = (content_cursor - *off + 1) as u64; b.store_uint_w(rel, width_code); }
            None => { b.store_uint_w(0, width_code); }
        }
    }
    b.store_leb(((offsets.len() as u64) << 2) | (width_code as u64))
}

// ── EventAttr serde ──────────────────────────────────────────────────────────
impl<'arena, G: EventFrozenPackedGraphGraph> EventAttr<'arena, G> {
    pub fn store(&self, b: &mut DagrBuilder) -> Result<NodeStoreRef, DagrError> {
        let _id = CycleId { type_id: G::EVENTATTR_TYPE_ID, index: self.index as usize };
        if let Some(r) = b.begin_storing_acyclic(_id) { return Ok(r); }
        let _ = self.store_packed(b)?;
        let _offset = b.cursor();
        b.record_node_offset(_id, _offset);
        Ok(NodeStoreRef::Offset(_offset))
    }

    pub fn store_packed(&self, b: &mut DagrBuilder) -> Result<NodeStoreRef, DagrError> {
        let _id = CycleId { type_id: G::EVENTATTR_TYPE_ID, index: self.index as usize };
        let _before = b.cursor();
        let _pr_row = self.graph.arena_of_event_attr().borrow();
        let _pr = &_pr_row[self.index as usize];
        let mut _obs0 = 0u8;
        _obs0 |= u8::from(_pr.key.is_some()) << 0;
        _obs0 |= u8::from(_pr.value.is_some()) << 1;
        if let Some(_s_value) = _pr.value.as_deref() {
            let _bs_value = _s_value.as_bytes();
            b.store_raw(_bs_value);
            b.store_leb(_bs_value.len() as u64);
        }
        if let Some(_s_key) = _pr.key.as_deref() {
            let _bs_key = _s_key.as_bytes();
            b.store_raw(_bs_key);
            b.store_leb(_bs_key.len() as u64);
        }
        b.store_u8(_obs0);
        b.store_leb((b.cursor() - _before) as u64);
        b.record_node_offset(_id, b.cursor());
        Ok(NodeStoreRef::Offset(b.cursor()))
    }
}

// ── Event serde ──────────────────────────────────────────────────────────
impl<'arena, G: EventFrozenPackedGraphGraph> Event<'arena, G> {
    pub fn store(&self, b: &mut DagrBuilder) -> Result<NodeStoreRef, DagrError> {
        let _id = CycleId { type_id: G::EVENT_TYPE_ID, index: self.index as usize };
        if let Some(r) = b.begin_storing_acyclic(_id) { return Ok(r); }
        let _ = self.store_packed(b)?;
        let _offset = b.cursor();
        b.record_node_offset(_id, _offset);
        Ok(NodeStoreRef::Offset(_offset))
    }

    pub fn store_packed(&self, b: &mut DagrBuilder) -> Result<NodeStoreRef, DagrError> {
        let _id = CycleId { type_id: G::EVENT_TYPE_ID, index: self.index as usize };
        let _before = b.cursor();
        let _pr_row = self.graph.arena_of_event().borrow();
        let _pr = &_pr_row[self.index as usize];
        let mut _obs0 = 0u8;
        _obs0 |= u8::from(_pr.event_id.is_some()) << 0;
        _obs0 |= u8::from(_pr.event_type.is_some()) << 1;
        _obs0 |= u8::from(self.occurred_at().is_some()) << 2;
        _obs0 |= u8::from(_pr.producer.is_some()) << 3;
        _obs0 |= u8::from(self.has_attrs()) << 4;
        let mut _ebs0 = 0u8;
        if let Some(_v_occurred_at) = self.occurred_at() { _ebs0 |= u8::from(crate::dagr_runtime::leb_length(crate::dagr_runtime::to_zigzag(_v_occurred_at as i64)) >= 8) << 0; }
        {
            let _attrs_arr = self.attrs();
            if self.has_attrs() {
                let _cnt_attrs = _attrs_arr.len();
                let _bef_attrs = b.cursor();
                for _e in _attrs_arr.iter().rev() {
                    _e.store_packed(b)?;
                }
                b.store_leb(_cnt_attrs as u64);
                b.store_leb((b.cursor() - _bef_attrs) as u64);
            }
        }
        if let Some(_s_producer) = _pr.producer.as_deref() {
            let _bs_producer = _s_producer.as_bytes();
            b.store_raw(_bs_producer);
            b.store_leb(_bs_producer.len() as u64);
        }
        if let Some(_v_occurred_at) = self.occurred_at() { if _ebs0 & 1 != 0 { b.store_i64(_v_occurred_at); } else { b.store_leb(crate::dagr_runtime::to_zigzag(_v_occurred_at as i64)); } }
        if let Some(_s_event_type) = _pr.event_type.as_deref() {
            let _bs_event_type = _s_event_type.as_bytes();
            b.store_raw(_bs_event_type);
            b.store_leb(_bs_event_type.len() as u64);
        }
        if let Some(_s_event_id) = _pr.event_id.as_deref() {
            let _bs_event_id = _s_event_id.as_bytes();
            b.store_raw(_bs_event_id);
            b.store_leb(_bs_event_id.len() as u64);
        }
        b.store_u8(_ebs0);
        b.store_u8(_obs0);
        b.store_leb((b.cursor() - _before) as u64);
        b.record_node_offset(_id, b.cursor());
        Ok(NodeStoreRef::Offset(b.cursor()))
    }
}

fn _restore_event_attr<'arena, G: EventFrozenPackedGraphGraph>(
    data: &'arena [u8], at: usize, arena: &'arena G,
    cache: &mut crate::dagr_runtime::RestoreCache,
) -> Result<EventAttr<'arena, G>, DagrError> {
    crate::dagr_runtime::depth_enter(cache)?;
    let _depth_r = (|| -> Result<EventAttr<'arena, G>, DagrError> {
    if at >= data.len() { return Err(DagrError::InvalidData); }
    let _cache_key = (G::EVENTATTR_TYPE_ID, at);
    let _vac = match cache.entry(_cache_key) {
        crate::dagr_runtime::CacheEntry::Vacant(_v) => _v,
        crate::dagr_runtime::CacheEntry::Occupied(_e) => {
        let idx = *_e.get();
        let a = arena.arena_of_event_attr().borrow();
        let _ = &a;
        return Ok(EventAttr { index: idx, graph: arena });
        }
    };
    let (_, _fp_leb_sz) = crate::dagr_runtime::read_leb(data, at)?;
    let _obs0 = *data.get(at + _fp_leb_sz + 0).ok_or(DagrError::InvalidData)?;
    let _blank = EventAttrValues { key: None, value: None };
    let _idx = {
        let mut _arr = arena.arena_of_event_attr().borrow_mut();
        let idx = _arr.len() as u32;
        _arr.push(_blank);
        idx
    };
    let _node = EventAttr { index: _idx, graph: arena };
    _vac.insert(_node.index);
    let mut _cur = at + _fp_leb_sz + 1;
    let _key_val = if _obs0 & 1 != 0 {
        let (_sv_key, _slb_key) = crate::dagr_runtime::read_leb(data, _cur)?;
        _cur += _slb_key;
        let _s_key = crate::dagr_runtime::str_from(data.get(_cur.._cur + _sv_key as usize).ok_or(DagrError::InvalidData)?).ok_or(DagrError::InvalidUtf8)?.to_owned();
        _cur += _sv_key as usize;
        Some(_s_key)
    } else { None };
    let _value_val = if _obs0 & 2 != 0 {
        let (_sv_value, _slb_value) = crate::dagr_runtime::read_leb(data, _cur)?;
        _cur += _slb_value;
        let _s_value = crate::dagr_runtime::str_from(data.get(_cur.._cur + _sv_value as usize).ok_or(DagrError::InvalidData)?).ok_or(DagrError::InvalidUtf8)?.to_owned();
        _cur += _sv_value as usize;
        Some(_s_value)
    } else { None };
    _node.set_key(_key_val.as_deref());
    _node.set_value(_value_val.as_deref());
    Ok(_node)
    })();
    crate::dagr_runtime::depth_leave(cache);
    _depth_r
}

fn _restore_event<'arena, G: EventFrozenPackedGraphGraph>(
    data: &'arena [u8], at: usize, arena: &'arena G,
    cache: &mut crate::dagr_runtime::RestoreCache,
) -> Result<Event<'arena, G>, DagrError> {
    crate::dagr_runtime::depth_enter(cache)?;
    let _depth_r = (|| -> Result<Event<'arena, G>, DagrError> {
    if at >= data.len() { return Err(DagrError::InvalidData); }
    let _cache_key = (G::EVENT_TYPE_ID, at);
    let _vac = match cache.entry(_cache_key) {
        crate::dagr_runtime::CacheEntry::Vacant(_v) => _v,
        crate::dagr_runtime::CacheEntry::Occupied(_e) => {
        let idx = *_e.get();
        let a = arena.arena_of_event().borrow();
        let _ = &a;
        return Ok(Event { index: idx, graph: arena });
        }
    };
    let (_, _fp_leb_sz) = crate::dagr_runtime::read_leb(data, at)?;
    let _obs0 = *data.get(at + _fp_leb_sz + 0).ok_or(DagrError::InvalidData)?;
    let _ebs0 = *data.get(at + _fp_leb_sz + 1).ok_or(DagrError::InvalidData)?;
    let _blank = EventValues { event_id: None, event_type: None, occurred_at: None, producer: None, attrs: vec![], _has_attrs: false };
    let _idx = {
        let mut _arr = arena.arena_of_event().borrow_mut();
        let idx = _arr.len() as u32;
        _arr.push(_blank);
        idx
    };
    let _node = Event { index: _idx, graph: arena };
    _vac.insert(_node.index);
    let mut _cur = at + _fp_leb_sz + 2;
    let _event_id_val = if _obs0 & 1 != 0 {
        let (_sv_event_id, _slb_event_id) = crate::dagr_runtime::read_leb(data, _cur)?;
        _cur += _slb_event_id;
        let _s_event_id = crate::dagr_runtime::str_from(data.get(_cur.._cur + _sv_event_id as usize).ok_or(DagrError::InvalidData)?).ok_or(DagrError::InvalidUtf8)?.to_owned();
        _cur += _sv_event_id as usize;
        Some(_s_event_id)
    } else { None };
    let _event_type_val = if _obs0 & 2 != 0 {
        let (_sv_event_type, _slb_event_type) = crate::dagr_runtime::read_leb(data, _cur)?;
        _cur += _slb_event_type;
        let _s_event_type = crate::dagr_runtime::str_from(data.get(_cur.._cur + _sv_event_type as usize).ok_or(DagrError::InvalidData)?).ok_or(DagrError::InvalidUtf8)?.to_owned();
        _cur += _sv_event_type as usize;
        Some(_s_event_type)
    } else { None };
    let _occurred_at_val = if _obs0 & 4 != 0 {
        let _rv = if _ebs0 & 1 != 0 {
            let _v = crate::dagr_runtime::read_i64(data, _cur)? as i64; _cur += 8; _v
        } else {
            let (_lv, _lb) = crate::dagr_runtime::read_leb(data, _cur)?; _cur += _lb; crate::dagr_runtime::from_zigzag(_lv) as i64
        };
        Some(_rv)
    } else { None };
    let _producer_val = if _obs0 & 8 != 0 {
        let (_sv_producer, _slb_producer) = crate::dagr_runtime::read_leb(data, _cur)?;
        _cur += _slb_producer;
        let _s_producer = crate::dagr_runtime::str_from(data.get(_cur.._cur + _sv_producer as usize).ok_or(DagrError::InvalidData)?).ok_or(DagrError::InvalidUtf8)?.to_owned();
        _cur += _sv_producer as usize;
        Some(_s_producer)
    } else { None };
    let _attrs_val = if _obs0 & 16 != 0 {
        let (_bsz_attrs, _blb_attrs) = crate::dagr_runtime::read_leb(data, _cur)?;
        _cur += _blb_attrs;
        let _arr_end_attrs = _cur + _bsz_attrs as usize;
        let (_cnt_attrs, _clb_attrs) = crate::dagr_runtime::read_leb(data, _cur)?;
        _cur += _clb_attrs;
        let mut _arr_attrs = Vec::with_capacity(_cnt_attrs as usize);
        for _ in 0.._cnt_attrs {
            let (_esz, _elb) = crate::dagr_runtime::read_leb(data, _cur)?;
            let _eat = _cur; _cur += _elb + _esz as usize;
            _arr_attrs.push(_restore_event_attr(data, _eat, arena, cache)?);
        }
        _cur = _arr_end_attrs;
        _arr_attrs
    } else { vec![] };
    _node.set_event_id(_event_id_val.as_deref());
    _node.set_event_type(_event_type_val.as_deref());
    _node.set_occurred_at(_occurred_at_val);
    _node.set_producer(_producer_val.as_deref());
    _node.set_attrs(&_attrs_val);
    if !(_obs0 & 16 != 0) { _node.clear_attrs(); }
    Ok(_node)
    })();
    crate::dagr_runtime::depth_leave(cache);
    _depth_r
}

#[allow(dead_code)]
fn _drain_pending<'arena, G: EventFrozenPackedGraphGraph>(
    data: &'arena [u8], arena: &'arena G, cache: &mut crate::dagr_runtime::RestoreCache,
) -> Result<(), DagrError> {
    let _ = (data, arena);
    while let Some((_tid, _at, _idx)) = cache.pending.pop() {
        let _saved = cache.depth();
        cache.set_depth(0);
        cache.set_depth(_saved);
    }
    Ok(())
}

// ── Arena serde ─────────────────────────────────────────────────────────────
impl<const ID: u64> EventFrozenPackedGraphArena<ID> {
    pub fn to_bytes(&self) -> Result<Vec<u8>, DagrError> {
        let root_opt = self.get_root();
        let root = root_opt.ok_or(DagrError::StaleReference)?;
        let mut b = DagrBuilder::with_hint(self.arena_of_event_attr().borrow().len() + self.arena_of_event().borrow().len());
        let root_ref = root.store(&mut b)?;
        let root_off = root_ref.to_offset().unwrap_or(0);
        b.store_leb(((b.cursor() - root_off) as u64) << 2);
        Ok(b.finalize())
    }

    /// Build the finished buffer (body, alignment, framing) into a caller-owned builder, so an
    /// encode loop reuses one buffer and its dedup maps. Start from a fresh or `reset()` builder;
    /// returns the buffer length, the bytes are `b.record_bytes()`. Same contract as the direct
    /// builder's `write_into`.
    pub fn write_into(&self, b: &mut DagrBuilder) -> Result<usize, DagrError> {
        let root = self.get_root().ok_or(DagrError::StaleReference)?;
        let root_ref = root.store(b)?;
        let root_off = root_ref.to_offset().unwrap_or(0);
        b.store_leb(((b.cursor() - root_off) as u64) << 2);
        Ok(b.cursor())
    }

    /// Like `to_bytes`, for a buffer that will travel `alignment_offset` bytes into an envelope
    /// (a frame header, a length word — 12 §14): its aligned arrays land on their boundary in
    /// the envelope's frame. With a caller-owned builder, `set_alignment_offset` + `write_into`.
    pub fn to_bytes_with_alignment_offset(&self, alignment_offset: usize) -> Result<Vec<u8>, DagrError> {
        let mut b = DagrBuilder::with_hint(self.arena_of_event_attr().borrow().len() + self.arena_of_event().borrow().len());
        b.set_alignment_offset(alignment_offset);
        self.write_into(&mut b)?;
        Ok(b.finalize())
    }

    /// Like `to_bytes`, but with an explicit `max_size` bound that sets the back-reference
    /// placeholder width (2 MiB -> 4 B, 1024 -> 2 B). Must match across producers for byte-identity.
    pub fn to_bytes_with_max_size(&self, max_size: usize) -> Result<Vec<u8>, DagrError> {
        let root = self.get_root().ok_or(DagrError::StaleReference)?;
        let mut b = DagrBuilder::with_max_size(max_size);
        let root_ref = root.store(&mut b)?;
        let root_off = root_ref.to_offset().unwrap_or(0);
        b.store_leb(((b.cursor() - root_off) as u64) << 2);
        Ok(b.finalize())
    }

    pub fn from_bytes(data: &[u8]) -> Result<Self, DagrError> {
        if data.is_empty() { return Ok(Self::new()); }
        let (framing, rl) = dagr_runtime::read_leb(data, 0)?;
        if (framing & 1) != 0 || ((framing >> 1) & 1) != 0 { return Err(DagrError::InvalidData); }
        let root_at = rl + (framing >> 2) as usize;
        let arena = Self::new();
        let mut cache = crate::dagr_runtime::RestoreCache::new();
        let root = _restore_event(data, root_at, &arena, &mut cache)?;
        _drain_pending(data, &arena, &mut cache)?;
        arena.set_root(Some(root));
        Ok(arena)
    }
}
#[allow(dead_code)]
fn _restore_ref_event_attr<'arena, G: EventFrozenPackedGraphGraph>(
    data: &'arena [u8], at: usize, arena: &'arena G, cache: &mut crate::dagr_runtime::RestoreCache,
) -> Result<EventAttr<'arena, G>, DagrError> {
    let _d = cache.depth();
    cache.set_depth(0);
    let _r = _restore_event_attr(data, at, arena, cache);
    cache.set_depth(_d);
    _r
}

#[allow(dead_code)]
fn _restore_ref_event<'arena, G: EventFrozenPackedGraphGraph>(
    data: &'arena [u8], at: usize, arena: &'arena G, cache: &mut crate::dagr_runtime::RestoreCache,
) -> Result<Event<'arena, G>, DagrError> {
    let _d = cache.depth();
    cache.set_depth(0);
    let _r = _restore_event(data, at, arena, cache);
    cache.set_depth(_d);
    _r
}
