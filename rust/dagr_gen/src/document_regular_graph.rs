#![allow(unsafe_code, dead_code, non_snake_case)]
use std::cell::{Cell, RefCell};
use std::collections::HashSet;
use std::fmt;
use std::hash::Hash;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct NodeRef { pub index: u32 }

// ── DocumentMetaValues ──────────────────────────────────────────────────────────
pub struct DocumentMetaValues {
    pub region: Option<String>,
    pub version: Option<i32>,
}

// ── DocumentItemValues ──────────────────────────────────────────────────────────
pub struct DocumentItemValues {
    pub sku: Option<String>,
    pub qty: Option<i32>,
    pub price_minor: Option<i64>,
}

// ── DocumentValues ──────────────────────────────────────────────────────────
pub struct DocumentValues {
    pub id: Option<String>,
    pub status: Option<i32>,
    pub meta: Option<NodeRef>,
    pub items: Vec<NodeRef>,
    pub(crate) _has_items: bool,
}

pub trait DocumentMetaArena {
    const DOCUMENTMETA_TYPE_ID: u64;
    fn arena_of_document_meta(&self) -> &RefCell<Vec<DocumentMetaValues>>;
}

pub trait DocumentItemArena {
    const DOCUMENTITEM_TYPE_ID: u64;
    fn arena_of_document_item(&self) -> &RefCell<Vec<DocumentItemValues>>;
}

pub trait DocumentArena {
    const DOCUMENT_TYPE_ID: u64;
    fn arena_of_document(&self) -> &RefCell<Vec<DocumentValues>>;
}

// ── DocumentRegularGraphGraph ─────────────────────────────────────────────────────────────────────
pub trait DocumentRegularGraphGraph: DocumentMetaArena + DocumentItemArena + DocumentArena {
    fn new_document_meta(&self, region: Option<&str>, version: Option<i32>) -> DocumentMeta<'_, Self> where Self: Sized {
        let _values = DocumentMetaValues {
                region: region.map(str::to_owned),
                version: version,
        };
        let index = {
            let mut _arena = self.arena_of_document_meta().borrow_mut();
            let idx = _arena.len() as u32;
            _arena.push(_values);
            idx
        };
        DocumentMeta { index: index, graph: self }
    }
    fn new_document_meta_defaulted(&self) -> DocumentMeta<'_, Self> where Self: Sized {
        self.new_document_meta(None, None)
    }
    fn new_document_item(&self, sku: Option<&str>, qty: Option<i32>, price_minor: Option<i64>) -> DocumentItem<'_, Self> where Self: Sized {
        let _values = DocumentItemValues {
                sku: sku.map(str::to_owned),
                qty: qty,
                price_minor: price_minor,
        };
        let index = {
            let mut _arena = self.arena_of_document_item().borrow_mut();
            let idx = _arena.len() as u32;
            _arena.push(_values);
            idx
        };
        DocumentItem { index: index, graph: self }
    }
    fn new_document_item_defaulted(&self) -> DocumentItem<'_, Self> where Self: Sized {
        self.new_document_item(None, None, None)
    }
    fn new_document(&self, id: Option<&str>, status: Option<i32>, meta: Option<DocumentMeta<'_, Self>>, items: &[DocumentItem<'_, Self>]) -> Document<'_, Self> where Self: Sized {
        let _values = DocumentValues {
                _has_items: true,
                id: id.map(str::to_owned),
                status: status,
                meta: meta.filter(|h| std::ptr::eq(h.graph as *const Self, self as *const Self)).map(|h| NodeRef { index: h.index }),
                items: items.iter().filter(|h| std::ptr::eq(h.graph as *const Self, self as *const Self)).map(|h| NodeRef { index: h.index }).collect(),
        };
        let index = {
            let mut _arena = self.arena_of_document().borrow_mut();
            let idx = _arena.len() as u32;
            _arena.push(_values);
            idx
        };
        Document { index: index, graph: self }
    }
    fn new_document_defaulted(&self) -> Document<'_, Self> where Self: Sized {
        let _n = self.new_document(None, None, None, &[]);
        _n.clear_items();
        _n
    }
}
impl<T: DocumentMetaArena + DocumentItemArena + DocumentArena> DocumentRegularGraphGraph for T {}

// ── DocumentMeta handle ────────────────────────────────────────────────────────
pub struct DocumentMeta<'arena, G: DocumentRegularGraphGraph> {
    pub(crate) index: u32,
    pub(crate) graph: &'arena G,
}

impl<'arena, G: DocumentRegularGraphGraph> Clone for DocumentMeta<'arena, G> {
    fn clone(&self) -> Self { DocumentMeta { index: self.index, graph: self.graph } }
}
impl<'arena, G: DocumentRegularGraphGraph> Copy for DocumentMeta<'arena, G> {}

impl<'arena, G: DocumentRegularGraphGraph> DocumentMeta<'arena, G> {
    pub fn region(&self) -> Option<String> {
        self.graph.arena_of_document_meta().borrow()[self.index as usize].region.clone()
    }
    pub fn set_region(&self, v: Option<&str>) {
        self.graph.arena_of_document_meta().borrow_mut()[self.index as usize].region = v.map(str::to_owned);
    }
    pub fn version(&self) -> Option<i32> {
        self.graph.arena_of_document_meta().borrow()[self.index as usize].version
    }
    pub fn set_version(&self, v: Option<i32>) {
        self.graph.arena_of_document_meta().borrow_mut()[self.index as usize].version = v;
    }

    fn _id(&self) -> (u64, usize, usize) {
        (G::DOCUMENTMETA_TYPE_ID, self.graph as *const G as usize, self.index as usize)
    }

    fn _hash_with<H: std::hash::Hasher>(&self, state: &mut H, visited: &mut HashSet<(u64, usize, usize)>) {
        if !visited.insert(self._id()) { return; }
        self.region().hash(state);
        self.version().hash(state);
    }

    fn _fmt_with(&self, f: &mut fmt::Formatter<'_>, visited: &mut HashSet<(u64, usize, usize)>) -> fmt::Result {
        if !visited.insert(self._id()) {
            return write!(f, "DocumentMeta@{}", self.index);
        }
        write!(f, "DocumentMeta@{} {{ ", self.index)?;
        write!(f, "region: {:?}, ", self.region())?;
        write!(f, "version: {:?}", self.version())?;
        write!(f, " }}")
    }

    fn _cycle_eq<B: DocumentRegularGraphGraph>(&self, other: &DocumentMeta<'_, B>,
        visited: &mut HashSet<((u64, usize, usize), (u64, usize, usize))>) -> bool {
        let pair = (self._id(), other._id());
        if visited.contains(&pair) { return true; }
        visited.insert(pair);
        if self.region() != other.region() { return false; }
        if self.version() != other.version() { return false; }
        true
    }
}

impl<'a, 'b, A: DocumentRegularGraphGraph, B: DocumentRegularGraphGraph> PartialEq<DocumentMeta<'b, B>> for DocumentMeta<'a, A> {
    fn eq(&self, other: &DocumentMeta<'b, B>) -> bool {
        let mut v = HashSet::new(); self._cycle_eq(other, &mut v)
    }
}
impl<'arena, G: DocumentRegularGraphGraph> Eq for DocumentMeta<'arena, G> {}

impl<'arena, G: DocumentRegularGraphGraph> std::hash::Hash for DocumentMeta<'arena, G> {
    fn hash<H: std::hash::Hasher>(&self, state: &mut H) {
        let mut v = HashSet::new(); self._hash_with(state, &mut v);
    }
}

impl<'arena, G: DocumentRegularGraphGraph> fmt::Display for DocumentMeta<'arena, G> {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let mut v = HashSet::new(); self._fmt_with(f, &mut v)
    }
}

// ── DocumentItem handle ────────────────────────────────────────────────────────
pub struct DocumentItem<'arena, G: DocumentRegularGraphGraph> {
    pub(crate) index: u32,
    pub(crate) graph: &'arena G,
}

impl<'arena, G: DocumentRegularGraphGraph> Clone for DocumentItem<'arena, G> {
    fn clone(&self) -> Self { DocumentItem { index: self.index, graph: self.graph } }
}
impl<'arena, G: DocumentRegularGraphGraph> Copy for DocumentItem<'arena, G> {}

impl<'arena, G: DocumentRegularGraphGraph> DocumentItem<'arena, G> {
    pub fn sku(&self) -> Option<String> {
        self.graph.arena_of_document_item().borrow()[self.index as usize].sku.clone()
    }
    pub fn set_sku(&self, v: Option<&str>) {
        self.graph.arena_of_document_item().borrow_mut()[self.index as usize].sku = v.map(str::to_owned);
    }
    pub fn qty(&self) -> Option<i32> {
        self.graph.arena_of_document_item().borrow()[self.index as usize].qty
    }
    pub fn set_qty(&self, v: Option<i32>) {
        self.graph.arena_of_document_item().borrow_mut()[self.index as usize].qty = v;
    }
    pub fn price_minor(&self) -> Option<i64> {
        self.graph.arena_of_document_item().borrow()[self.index as usize].price_minor
    }
    pub fn set_price_minor(&self, v: Option<i64>) {
        self.graph.arena_of_document_item().borrow_mut()[self.index as usize].price_minor = v;
    }

    fn _id(&self) -> (u64, usize, usize) {
        (G::DOCUMENTITEM_TYPE_ID, self.graph as *const G as usize, self.index as usize)
    }

    fn _hash_with<H: std::hash::Hasher>(&self, state: &mut H, visited: &mut HashSet<(u64, usize, usize)>) {
        if !visited.insert(self._id()) { return; }
        self.sku().hash(state);
        self.qty().hash(state);
        self.price_minor().hash(state);
    }

    fn _fmt_with(&self, f: &mut fmt::Formatter<'_>, visited: &mut HashSet<(u64, usize, usize)>) -> fmt::Result {
        if !visited.insert(self._id()) {
            return write!(f, "DocumentItem@{}", self.index);
        }
        write!(f, "DocumentItem@{} {{ ", self.index)?;
        write!(f, "sku: {:?}, ", self.sku())?;
        write!(f, "qty: {:?}, ", self.qty())?;
        write!(f, "price_minor: {:?}", self.price_minor())?;
        write!(f, " }}")
    }

    fn _cycle_eq<B: DocumentRegularGraphGraph>(&self, other: &DocumentItem<'_, B>,
        visited: &mut HashSet<((u64, usize, usize), (u64, usize, usize))>) -> bool {
        let pair = (self._id(), other._id());
        if visited.contains(&pair) { return true; }
        visited.insert(pair);
        if self.sku() != other.sku() { return false; }
        if self.qty() != other.qty() { return false; }
        if self.price_minor() != other.price_minor() { return false; }
        true
    }
}

impl<'a, 'b, A: DocumentRegularGraphGraph, B: DocumentRegularGraphGraph> PartialEq<DocumentItem<'b, B>> for DocumentItem<'a, A> {
    fn eq(&self, other: &DocumentItem<'b, B>) -> bool {
        let mut v = HashSet::new(); self._cycle_eq(other, &mut v)
    }
}
impl<'arena, G: DocumentRegularGraphGraph> Eq for DocumentItem<'arena, G> {}

impl<'arena, G: DocumentRegularGraphGraph> std::hash::Hash for DocumentItem<'arena, G> {
    fn hash<H: std::hash::Hasher>(&self, state: &mut H) {
        let mut v = HashSet::new(); self._hash_with(state, &mut v);
    }
}

impl<'arena, G: DocumentRegularGraphGraph> fmt::Display for DocumentItem<'arena, G> {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let mut v = HashSet::new(); self._fmt_with(f, &mut v)
    }
}

// ── Document handle ────────────────────────────────────────────────────────
pub struct Document<'arena, G: DocumentRegularGraphGraph> {
    pub(crate) index: u32,
    pub(crate) graph: &'arena G,
}

impl<'arena, G: DocumentRegularGraphGraph> Clone for Document<'arena, G> {
    fn clone(&self) -> Self { Document { index: self.index, graph: self.graph } }
}
impl<'arena, G: DocumentRegularGraphGraph> Copy for Document<'arena, G> {}

impl<'arena, G: DocumentRegularGraphGraph> Document<'arena, G> {
    pub fn id(&self) -> Option<String> {
        self.graph.arena_of_document().borrow()[self.index as usize].id.clone()
    }
    pub fn set_id(&self, v: Option<&str>) {
        self.graph.arena_of_document().borrow_mut()[self.index as usize].id = v.map(str::to_owned);
    }
    pub fn status(&self) -> Option<i32> {
        self.graph.arena_of_document().borrow()[self.index as usize].status
    }
    pub fn set_status(&self, v: Option<i32>) {
        self.graph.arena_of_document().borrow_mut()[self.index as usize].status = v;
    }
    pub fn meta(&self) -> Option<DocumentMeta<'arena, G>> {
        let nr = {
            let arena = self.graph.arena_of_document().borrow();
            arena.get(self.index as usize)
                .and_then(|v| v.meta)
        };
        nr.and_then(|nr| {
            let a = self.graph.arena_of_document_meta().borrow();
            a.get(nr.index as usize)
                .map(|_| DocumentMeta { index: nr.index, graph: self.graph })
        })
    }
    pub fn set_meta(&self, v: Option<DocumentMeta<'_, G>>) {
        let nr = v.filter(|h| std::ptr::eq(h.graph as *const G, self.graph as *const G))
                  .map(|h| NodeRef { index: h.index });
        self.graph.arena_of_document().borrow_mut()[self.index as usize].meta = nr;
    }
    pub fn items(&self) -> Vec<DocumentItem<'arena, G>> {
        let nrs: Vec<_> = {
            let arena = self.graph.arena_of_document().borrow();
            match arena.get(self.index as usize) {
                Some(v) => v.items.clone(),
                _ => return vec![],
            }
        };
        nrs.into_iter().map(|nr| DocumentItem { index: nr.index, graph: self.graph }).collect()
    }
    pub fn set_items(&self, vs: &[DocumentItem<'_, G>]) {
        self.graph.arena_of_document().borrow_mut()[self.index as usize]._has_items = true;
        let nrs = vs.iter()
            .filter(|h| std::ptr::eq(h.graph as *const G, self.graph as *const G))
            .map(|h| NodeRef { index: h.index }).collect();
        self.graph.arena_of_document().borrow_mut()[self.index as usize].items = nrs;
    }
    pub fn push_items(&self, v: DocumentItem<'_, G>) {
        self.graph.arena_of_document().borrow_mut()[self.index as usize]._has_items = true;
        if std::ptr::eq(v.graph as *const G, self.graph as *const G) {
            let nr = NodeRef { index: v.index };
            self.graph.arena_of_document().borrow_mut()[self.index as usize].items.push(nr);
        }
    }
    /// Whether the optional array is PRESENT (it may still be empty).
    pub fn has_items(&self) -> bool {
        let _r = self.graph.arena_of_document().borrow();
        _r[self.index as usize]._has_items || !_r[self.index as usize].items.is_empty()
    }
    /// Make the optional array present, as it is (an empty one: present and empty).
    pub fn mark_items_present(&self) {
        self.graph.arena_of_document().borrow_mut()[self.index as usize]._has_items = true;
    }
    /// Make the optional array absent.
    pub fn clear_items(&self) {
        let mut _r = self.graph.arena_of_document().borrow_mut();
        _r[self.index as usize].items.clear();
        _r[self.index as usize]._has_items = false;
    }

    fn _id(&self) -> (u64, usize, usize) {
        (G::DOCUMENT_TYPE_ID, self.graph as *const G as usize, self.index as usize)
    }

    fn _hash_with<H: std::hash::Hasher>(&self, state: &mut H, visited: &mut HashSet<(u64, usize, usize)>) {
        if !visited.insert(self._id()) { return; }
        self.id().hash(state);
        self.status().hash(state);
        if let Some(v) = self.meta() { v._hash_with(state, visited); }
        for v in &self.items() { v._hash_with(state, visited); }
    }

    fn _fmt_with(&self, f: &mut fmt::Formatter<'_>, visited: &mut HashSet<(u64, usize, usize)>) -> fmt::Result {
        if !visited.insert(self._id()) {
            return write!(f, "Document@{}", self.index);
        }
        write!(f, "Document@{} {{ ", self.index)?;
        write!(f, "id: {:?}, ", self.id())?;
        write!(f, "status: {:?}, ", self.status())?;
        write!(f, "meta: ")?;
        match self.meta() { Some(v) => v._fmt_with(f, visited)?, None => write!(f, "None")? };
        write!(f, ", ")?;
        write!(f, "items: [")?;
        { let _items = self.items(); for (_i, _v) in _items.iter().enumerate() {
            if _i > 0 { write!(f, ", ")?; } _v._fmt_with(f, visited)?;
        } }
        write!(f, "]")?;
        write!(f, " }}")
    }

    fn _cycle_eq<B: DocumentRegularGraphGraph>(&self, other: &Document<'_, B>,
        visited: &mut HashSet<((u64, usize, usize), (u64, usize, usize))>) -> bool {
        let pair = (self._id(), other._id());
        if visited.contains(&pair) { return true; }
        visited.insert(pair);
        if self.id() != other.id() { return false; }
        if self.status() != other.status() { return false; }
        match (self.meta(), other.meta()) {
            (None, None) => {}
            (Some(a), Some(b)) => { if !a._cycle_eq(&b, visited) { return false; } }
            _ => return false,
        }
        { let sa = self.items(); let sb = other.items();
          if sa.len() != sb.len() { return false; }
          if !sa.iter().zip(sb.iter()).all(|(a, b)| a._cycle_eq(b, visited)) { return false; } }
        true
    }
}

impl<'a, 'b, A: DocumentRegularGraphGraph, B: DocumentRegularGraphGraph> PartialEq<Document<'b, B>> for Document<'a, A> {
    fn eq(&self, other: &Document<'b, B>) -> bool {
        let mut v = HashSet::new(); self._cycle_eq(other, &mut v)
    }
}
impl<'arena, G: DocumentRegularGraphGraph> Eq for Document<'arena, G> {}

impl<'arena, G: DocumentRegularGraphGraph> std::hash::Hash for Document<'arena, G> {
    fn hash<H: std::hash::Hasher>(&self, state: &mut H) {
        let mut v = HashSet::new(); self._hash_with(state, &mut v);
    }
}

impl<'arena, G: DocumentRegularGraphGraph> fmt::Display for Document<'arena, G> {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let mut v = HashSet::new(); self._fmt_with(f, &mut v)
    }
}

// ── DocumentRegularGraphArena<const ID: u64> ─────────────────────────────────────────────────────
pub struct DocumentRegularGraphArena<const ID: u64> {
    arena_of_document_meta: RefCell<Vec<DocumentMetaValues>>,
    arena_of_document_item: RefCell<Vec<DocumentItemValues>>,
    arena_of_document: RefCell<Vec<DocumentValues>>,
    root: Cell<Option<NodeRef>>,
}

impl<const ID: u64> DocumentMetaArena for DocumentRegularGraphArena<ID> {
    const DOCUMENTMETA_TYPE_ID: u64 = ID * 100 + 0;
    fn arena_of_document_meta(&self) -> &RefCell<Vec<DocumentMetaValues>> {
        &self.arena_of_document_meta
    }
}

impl<const ID: u64> DocumentItemArena for DocumentRegularGraphArena<ID> {
    const DOCUMENTITEM_TYPE_ID: u64 = ID * 100 + 1;
    fn arena_of_document_item(&self) -> &RefCell<Vec<DocumentItemValues>> {
        &self.arena_of_document_item
    }
}

impl<const ID: u64> DocumentArena for DocumentRegularGraphArena<ID> {
    const DOCUMENT_TYPE_ID: u64 = ID * 100 + 2;
    fn arena_of_document(&self) -> &RefCell<Vec<DocumentValues>> {
        &self.arena_of_document
    }
}

impl<const ID: u64> DocumentRegularGraphArena<ID> {
    pub fn new() -> Self {
        DocumentRegularGraphArena {
            arena_of_document_meta: RefCell::new(Vec::new()),
            arena_of_document_item: RefCell::new(Vec::new()),
            arena_of_document: RefCell::new(Vec::new()),
            root: Cell::new(None),
        }
    }

    pub fn get_root(&self) -> Option<Document<'_, Self>> {
        self.root.get().and_then(|nr| {
            let a = self.arena_of_document().borrow();
            a.get(nr.index as usize)
                .map(|_| Document { index: nr.index, graph: self })
        })
    }

    pub fn set_root(&self, node: Option<Document<'_, Self>>) {
        self.root.set(node.map(|h| NodeRef { index: h.index }));
    }
}

impl<const ID: u64> Default for DocumentRegularGraphArena<ID> {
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

// ── DocumentMeta serde ──────────────────────────────────────────────────────────
impl<'arena, G: DocumentRegularGraphGraph> DocumentMeta<'arena, G> {
    pub fn store(&self, b: &mut DagrBuilder) -> Result<NodeStoreRef, DagrError> {
        let _id = CycleId { type_id: G::DOCUMENTMETA_TYPE_ID, index: self.index as usize };
        if let Some(r) = b.begin_storing_acyclic(_id) { return Ok(r); }
        let _pr_row = self.graph.arena_of_document_meta().borrow();
        let _pr = &_pr_row[self.index as usize];
        let _region_off = _pr.region.as_deref().map(|s| b.store_string(s));
        let _version_ptr = self.version().map(|v| b.store_i32(v));
        let _region_ptr = _region_off.map(|off| b.store_forward_pointer(off));
        let _offset = b.store_vtable(&[_region_ptr, _version_ptr]);
        b.record_node_offset(_id, _offset);
        Ok(NodeStoreRef::Offset(_offset))
    }

    pub fn store_packed(&self, b: &mut DagrBuilder) -> Result<NodeStoreRef, DagrError> {
        let _id = CycleId { type_id: G::DOCUMENTMETA_TYPE_ID, index: self.index as usize };
        let _before = b.cursor();
        let _pr_row = self.graph.arena_of_document_meta().borrow();
        let _pr = &_pr_row[self.index as usize];
        if let Some(_v) = self.version() {
            let _zz = crate::dagr_runtime::to_zigzag(_v as i64);
            if crate::dagr_runtime::leb_length(_zz) < 4 {
                b.store_leb(_zz); b.store_leb((1u64 << 1) | 0);
            } else { b.store_i32(_v); b.store_leb((1u64 << 1) | 1); }
        }
        if let Some(_s) = _pr.region.as_deref() { let _bs = _s.as_bytes(); b.store_raw(_bs); b.store_leb(_bs.len() as u64); b.store_leb((0u64 << 1) | 1); }
        b.store_leb((b.cursor() - _before) as u64);
        b.record_node_offset(_id, b.cursor());
        Ok(NodeStoreRef::Offset(b.cursor()))
    }
}

// ── DocumentItem serde ──────────────────────────────────────────────────────────
impl<'arena, G: DocumentRegularGraphGraph> DocumentItem<'arena, G> {
    pub fn store(&self, b: &mut DagrBuilder) -> Result<NodeStoreRef, DagrError> {
        let _id = CycleId { type_id: G::DOCUMENTITEM_TYPE_ID, index: self.index as usize };
        if let Some(r) = b.begin_storing_acyclic(_id) { return Ok(r); }
        let _pr_row = self.graph.arena_of_document_item().borrow();
        let _pr = &_pr_row[self.index as usize];
        let _sku_off = _pr.sku.as_deref().map(|s| b.store_string(s));
        let _price_minor_ptr = self.price_minor().map(|v| b.store_i64(v));
        let _qty_ptr = self.qty().map(|v| b.store_i32(v));
        let _sku_ptr = _sku_off.map(|off| b.store_forward_pointer(off));
        let _offset = b.store_vtable(&[_sku_ptr, _qty_ptr, _price_minor_ptr]);
        b.record_node_offset(_id, _offset);
        Ok(NodeStoreRef::Offset(_offset))
    }

    pub fn store_packed(&self, b: &mut DagrBuilder) -> Result<NodeStoreRef, DagrError> {
        let _id = CycleId { type_id: G::DOCUMENTITEM_TYPE_ID, index: self.index as usize };
        let _before = b.cursor();
        let _pr_row = self.graph.arena_of_document_item().borrow();
        let _pr = &_pr_row[self.index as usize];
        if let Some(_v) = self.price_minor() {
            let _zz = crate::dagr_runtime::to_zigzag(_v as i64);
            if crate::dagr_runtime::leb_length(_zz) < 8 {
                b.store_leb(_zz); b.store_leb((2u64 << 1) | 0);
            } else { b.store_i64(_v); b.store_leb((2u64 << 1) | 1); }
        }
        if let Some(_v) = self.qty() {
            let _zz = crate::dagr_runtime::to_zigzag(_v as i64);
            if crate::dagr_runtime::leb_length(_zz) < 4 {
                b.store_leb(_zz); b.store_leb((1u64 << 1) | 0);
            } else { b.store_i32(_v); b.store_leb((1u64 << 1) | 1); }
        }
        if let Some(_s) = _pr.sku.as_deref() { let _bs = _s.as_bytes(); b.store_raw(_bs); b.store_leb(_bs.len() as u64); b.store_leb((0u64 << 1) | 1); }
        b.store_leb((b.cursor() - _before) as u64);
        b.record_node_offset(_id, b.cursor());
        Ok(NodeStoreRef::Offset(b.cursor()))
    }
}

// ── Document serde ──────────────────────────────────────────────────────────
impl<'arena, G: DocumentRegularGraphGraph> Document<'arena, G> {
    pub fn store(&self, b: &mut DagrBuilder) -> Result<NodeStoreRef, DagrError> {
        let _id = CycleId { type_id: G::DOCUMENT_TYPE_ID, index: self.index as usize };
        if let Some(r) = b.begin_storing_acyclic(_id) { return Ok(r); }
        let _pr_row = self.graph.arena_of_document().borrow();
        let _pr = &_pr_row[self.index as usize];
        let _items_off = if !self.has_items() { None } else {
            let mut _items_items = b.take_ref_scratch();
            {
                let _row_items = self.graph.arena_of_document().borrow();
                let _refs_items = &_row_items[self.index as usize].items;
                let _cb_items = self.graph.arena_of_document_item().borrow();
                for _nr in _refs_items.iter().rev() {
                    if _cb_items.get(_nr.index as usize).is_some() {
                        if let Ok(_r) = (DocumentItem { index: _nr.index, graph: self.graph }).store(b) { _items_items.push(_r); }
                    }
                }
            }
            let _items_off: Option<usize> = Some(b.store_node_ref_array(&_items_items, b.cursor()));
            b.return_ref_scratch(_items_items);
            _items_off
        };
        let _meta_off = if let Some(n) = self.meta() { n.store(b).ok() } else { None };
        let _id_off = _pr.id.as_deref().map(|s| b.store_string(s));
        let _items_ptr = _items_off.map(|off| b.store_forward_pointer(off));
        let _meta_ptr = _meta_off.map(|r| b.store_bidir_pointer(r));
        let _status_ptr = self.status().map(|v| b.store_i32(v));
        let _id_ptr = _id_off.map(|off| b.store_forward_pointer(off));
        let _offset = b.store_vtable(&[_id_ptr, _status_ptr, _meta_ptr, _items_ptr]);
        b.record_node_offset(_id, _offset);
        Ok(NodeStoreRef::Offset(_offset))
    }

    pub fn store_packed(&self, b: &mut DagrBuilder) -> Result<NodeStoreRef, DagrError> {
        let _id = CycleId { type_id: G::DOCUMENT_TYPE_ID, index: self.index as usize };
        let _before = b.cursor();
        let _pr_row = self.graph.arena_of_document().borrow();
        let _pr = &_pr_row[self.index as usize];
        {
            let _row_items = self.graph.arena_of_document().borrow();
            let _refs_items = &_row_items[self.index as usize].items;
            let _cb_items = self.graph.arena_of_document_item().borrow();
            let _valid_items = _refs_items.iter().filter(|_nr| _cb_items.get(_nr.index as usize).is_some()).count();
            if _valid_items > 0 || self.has_items() {
                let _bef = b.cursor();
                for _nr in _refs_items.iter().rev() {
                    if _cb_items.get(_nr.index as usize).is_some() {
                        DocumentItem { index: _nr.index, graph: self.graph }.store_packed(b)?;
                    }
                }
                b.store_leb(_valid_items as u64);
                b.store_leb((b.cursor() - _bef) as u64);
                b.store_leb((3u64 << 1) | 1);
            }
        }
        if let Some(_n) = self.meta() {
            _n.store_packed(b)?;
            b.store_leb((2u64 << 1) | 1);
        }
        if let Some(_v) = self.status() {
            let _zz = crate::dagr_runtime::to_zigzag(_v as i64);
            if crate::dagr_runtime::leb_length(_zz) < 4 {
                b.store_leb(_zz); b.store_leb((1u64 << 1) | 0);
            } else { b.store_i32(_v); b.store_leb((1u64 << 1) | 1); }
        }
        if let Some(_s) = _pr.id.as_deref() { let _bs = _s.as_bytes(); b.store_raw(_bs); b.store_leb(_bs.len() as u64); b.store_leb((0u64 << 1) | 1); }
        b.store_leb((b.cursor() - _before) as u64);
        b.record_node_offset(_id, b.cursor());
        Ok(NodeStoreRef::Offset(b.cursor()))
    }
}

fn _restore_document_meta<'arena, G: DocumentRegularGraphGraph>(
    data: &'arena [u8], at: usize, arena: &'arena G,
    cache: &mut crate::dagr_runtime::RestoreCache,
) -> Result<DocumentMeta<'arena, G>, DagrError> {
    if at >= data.len() { return Err(DagrError::InvalidData); }
    let _cache_key = (G::DOCUMENTMETA_TYPE_ID, at);
    let _vac = match cache.entry(_cache_key) {
        crate::dagr_runtime::CacheEntry::Vacant(_v) => _v,
        crate::dagr_runtime::CacheEntry::Occupied(_e) => {
        let idx = *_e.get();
        let a = arena.arena_of_document_meta().borrow();
        let _ = &a;
        return Ok(DocumentMeta { index: idx, graph: arena });
        }
    };
    let _blank = DocumentMetaValues { region: None, version: None };
    let _idx = {
        let mut _arr = arena.arena_of_document_meta().borrow_mut();
        let idx = _arr.len() as u32;
        _arr.push(_blank);
        idx
    };
    let _node = DocumentMeta { index: _idx, graph: arena };
    _vac.insert(_node.index);
    cache.pending.push((G::DOCUMENTMETA_TYPE_ID, at, _node.index));
    Ok(_node)
}

#[allow(dead_code)]
fn _restore_now_document_meta<'arena, G: DocumentRegularGraphGraph>(
    data: &'arena [u8], at: usize, arena: &'arena G, cache: &mut crate::dagr_runtime::RestoreCache,
) -> Result<DocumentMeta<'arena, G>, DagrError> {
    let _n = _restore_document_meta(data, at, arena, cache)?;
    _drain_pending(data, arena, cache)?;
    Ok(_n)
}

fn _fill_document_meta<'arena, G: DocumentRegularGraphGraph>(
    data: &'arena [u8], at: usize, arena: &'arena G,
    cache: &mut crate::dagr_runtime::RestoreCache, _fill_idx: u32,
) -> Result<DocumentMeta<'arena, G>, DagrError> {
    crate::dagr_runtime::depth_enter(cache)?;
    let _depth_r = (|| -> Result<DocumentMeta<'arena, G>, DagrError> {
    if at >= data.len() { return Err(DagrError::InvalidData); }
    let _cache_key = (G::DOCUMENTMETA_TYPE_ID, at);
    let _ = _cache_key;
    let _node = DocumentMeta { index: _fill_idx, graph: arena };
    let _slots = crate::dagr_runtime::read_vtable(data, at)?;
    let _region_val = _slots.slot(0).map(|fwd| -> Result<String, DagrError> { Ok(crate::dagr_runtime::read_string(data, crate::dagr_runtime::read_forward_pointer(data, fwd)?)?) }).transpose()?;
    let _version_val = _slots.slot(1).map(|at| crate::dagr_runtime::read_i32(data, at).unwrap_or_default() as i32);
    _node.set_region(_region_val.as_deref());
    _node.set_version(_version_val);
    Ok(_node)
    })();
    crate::dagr_runtime::depth_leave(cache);
    _depth_r
}

fn _restore_document_item<'arena, G: DocumentRegularGraphGraph>(
    data: &'arena [u8], at: usize, arena: &'arena G,
    cache: &mut crate::dagr_runtime::RestoreCache,
) -> Result<DocumentItem<'arena, G>, DagrError> {
    if at >= data.len() { return Err(DagrError::InvalidData); }
    let _cache_key = (G::DOCUMENTITEM_TYPE_ID, at);
    let _vac = match cache.entry(_cache_key) {
        crate::dagr_runtime::CacheEntry::Vacant(_v) => _v,
        crate::dagr_runtime::CacheEntry::Occupied(_e) => {
        let idx = *_e.get();
        let a = arena.arena_of_document_item().borrow();
        let _ = &a;
        return Ok(DocumentItem { index: idx, graph: arena });
        }
    };
    let _blank = DocumentItemValues { sku: None, qty: None, price_minor: None };
    let _idx = {
        let mut _arr = arena.arena_of_document_item().borrow_mut();
        let idx = _arr.len() as u32;
        _arr.push(_blank);
        idx
    };
    let _node = DocumentItem { index: _idx, graph: arena };
    _vac.insert(_node.index);
    cache.pending.push((G::DOCUMENTITEM_TYPE_ID, at, _node.index));
    Ok(_node)
}

#[allow(dead_code)]
fn _restore_now_document_item<'arena, G: DocumentRegularGraphGraph>(
    data: &'arena [u8], at: usize, arena: &'arena G, cache: &mut crate::dagr_runtime::RestoreCache,
) -> Result<DocumentItem<'arena, G>, DagrError> {
    let _n = _restore_document_item(data, at, arena, cache)?;
    _drain_pending(data, arena, cache)?;
    Ok(_n)
}

fn _fill_document_item<'arena, G: DocumentRegularGraphGraph>(
    data: &'arena [u8], at: usize, arena: &'arena G,
    cache: &mut crate::dagr_runtime::RestoreCache, _fill_idx: u32,
) -> Result<DocumentItem<'arena, G>, DagrError> {
    crate::dagr_runtime::depth_enter(cache)?;
    let _depth_r = (|| -> Result<DocumentItem<'arena, G>, DagrError> {
    if at >= data.len() { return Err(DagrError::InvalidData); }
    let _cache_key = (G::DOCUMENTITEM_TYPE_ID, at);
    let _ = _cache_key;
    let _node = DocumentItem { index: _fill_idx, graph: arena };
    let _slots = crate::dagr_runtime::read_vtable(data, at)?;
    let _sku_val = _slots.slot(0).map(|fwd| -> Result<String, DagrError> { Ok(crate::dagr_runtime::read_string(data, crate::dagr_runtime::read_forward_pointer(data, fwd)?)?) }).transpose()?;
    let _qty_val = _slots.slot(1).map(|at| crate::dagr_runtime::read_i32(data, at).unwrap_or_default() as i32);
    let _price_minor_val = _slots.slot(2).map(|at| crate::dagr_runtime::read_i64(data, at).unwrap_or_default() as i64);
    _node.set_sku(_sku_val.as_deref());
    _node.set_qty(_qty_val);
    _node.set_price_minor(_price_minor_val);
    Ok(_node)
    })();
    crate::dagr_runtime::depth_leave(cache);
    _depth_r
}

fn _restore_document<'arena, G: DocumentRegularGraphGraph>(
    data: &'arena [u8], at: usize, arena: &'arena G,
    cache: &mut crate::dagr_runtime::RestoreCache,
) -> Result<Document<'arena, G>, DagrError> {
    if at >= data.len() { return Err(DagrError::InvalidData); }
    let _cache_key = (G::DOCUMENT_TYPE_ID, at);
    let _vac = match cache.entry(_cache_key) {
        crate::dagr_runtime::CacheEntry::Vacant(_v) => _v,
        crate::dagr_runtime::CacheEntry::Occupied(_e) => {
        let idx = *_e.get();
        let a = arena.arena_of_document().borrow();
        let _ = &a;
        return Ok(Document { index: idx, graph: arena });
        }
    };
    let _blank = DocumentValues { id: None, status: None, meta: None, items: vec![], _has_items: false };
    let _idx = {
        let mut _arr = arena.arena_of_document().borrow_mut();
        let idx = _arr.len() as u32;
        _arr.push(_blank);
        idx
    };
    let _node = Document { index: _idx, graph: arena };
    _vac.insert(_node.index);
    cache.pending.push((G::DOCUMENT_TYPE_ID, at, _node.index));
    Ok(_node)
}

#[allow(dead_code)]
fn _restore_now_document<'arena, G: DocumentRegularGraphGraph>(
    data: &'arena [u8], at: usize, arena: &'arena G, cache: &mut crate::dagr_runtime::RestoreCache,
) -> Result<Document<'arena, G>, DagrError> {
    let _n = _restore_document(data, at, arena, cache)?;
    _drain_pending(data, arena, cache)?;
    Ok(_n)
}

fn _fill_document<'arena, G: DocumentRegularGraphGraph>(
    data: &'arena [u8], at: usize, arena: &'arena G,
    cache: &mut crate::dagr_runtime::RestoreCache, _fill_idx: u32,
) -> Result<Document<'arena, G>, DagrError> {
    crate::dagr_runtime::depth_enter(cache)?;
    let _depth_r = (|| -> Result<Document<'arena, G>, DagrError> {
    if at >= data.len() { return Err(DagrError::InvalidData); }
    let _cache_key = (G::DOCUMENT_TYPE_ID, at);
    let _ = _cache_key;
    let _node = Document { index: _fill_idx, graph: arena };
    let _slots = crate::dagr_runtime::read_vtable(data, at)?;
    let _id_val = _slots.slot(0).map(|fwd| -> Result<String, DagrError> { Ok(crate::dagr_runtime::read_string(data, crate::dagr_runtime::read_forward_pointer(data, fwd)?)?) }).transpose()?;
    let _status_val = _slots.slot(1).map(|at| crate::dagr_runtime::read_i32(data, at).unwrap_or_default() as i32);
    let _meta_val = _slots.slot(2).map(|bp_at| _restore_document_meta(data, crate::dagr_runtime::read_bidir_pointer(data, bp_at)?, arena, cache)).transpose()?;
    let _items_val = if let Some(fwd) = _slots.slot(3) {
        let at = crate::dagr_runtime::read_forward_pointer(data, fwd)?;
        let _items: Result<Vec<_>, DagrError> = crate::dagr_runtime::read_node_ref_array(data, at)?.into_iter()
            .filter_map(|p| p.map(|a| _restore_document_item(data, a, arena, cache)))
            .collect();
        _items?
    } else { vec![] };
    _node.set_id(_id_val.as_deref());
    _node.set_status(_status_val);
    _node.set_meta(_meta_val);
    _node.set_items(&_items_val);
    if _slots.slot(3).is_none() { _node.clear_items(); }
    Ok(_node)
    })();
    crate::dagr_runtime::depth_leave(cache);
    _depth_r
}

#[allow(dead_code)]
fn _drain_pending<'arena, G: DocumentRegularGraphGraph>(
    data: &'arena [u8], arena: &'arena G, cache: &mut crate::dagr_runtime::RestoreCache,
) -> Result<(), DagrError> {
    while let Some((_tid, _at, _idx)) = cache.pending.pop() {
        let _saved = cache.depth();
        cache.set_depth(0);
        if _tid == G::DOCUMENTMETA_TYPE_ID {
            _fill_document_meta(data, _at, arena, cache, _idx)?;
        } else if _tid == G::DOCUMENTITEM_TYPE_ID {
            _fill_document_item(data, _at, arena, cache, _idx)?;
        } else if _tid == G::DOCUMENT_TYPE_ID {
            _fill_document(data, _at, arena, cache, _idx)?;
        }
        cache.set_depth(_saved);
    }
    Ok(())
}

// ── Arena serde ─────────────────────────────────────────────────────────────
impl<const ID: u64> DocumentRegularGraphArena<ID> {
    pub fn to_bytes(&self) -> Result<Vec<u8>, DagrError> {
        let root_opt = self.get_root();
        let root = root_opt.ok_or(DagrError::StaleReference)?;
        let mut b = DagrBuilder::with_hint(self.arena_of_document_meta().borrow().len() + self.arena_of_document_item().borrow().len() + self.arena_of_document().borrow().len());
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
        let mut b = DagrBuilder::with_hint(self.arena_of_document_meta().borrow().len() + self.arena_of_document_item().borrow().len() + self.arena_of_document().borrow().len());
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
        let root = _restore_document(data, root_at, &arena, &mut cache)?;
        _drain_pending(data, &arena, &mut cache)?;
        arena.set_root(Some(root));
        Ok(arena)
    }
}