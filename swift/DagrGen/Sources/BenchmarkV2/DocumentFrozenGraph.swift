import Foundation

public enum DocumentFrozenGraph {
    public struct DocumentMetaValues {
        public var region: String? = nil
        public var version: Int32? = nil
    }

    public struct DocumentItemValues {
        public var sku: String? = nil
        public var qty: Int32? = nil
        public var price_minor: Int64? = nil
    }

    public struct DocumentValues {
        public var id: String? = nil
        public var status: Int32? = nil
        public var meta: UInt64? = nil
        public var items: [UInt64] = []
        public var _hasItems: Bool = true
    }

    public protocol DocumentMetaArena: AnyObject {
        static var documentMetaTypeId: Int { get }
        var arenaOfDocumentMeta: [DocumentMetaValues] { get set }
    }

    public protocol DocumentItemArena: AnyObject {
        static var documentItemTypeId: Int { get }
        var arenaOfDocumentItem: [DocumentItemValues] { get set }
    }

    public protocol DocumentArena: AnyObject {
        static var documentTypeId: Int { get }
        var arenaOfDocument: [DocumentValues] { get set }
    }

    public typealias DocumentFrozenGraphGraph = DocumentArena & DocumentItemArena & DocumentMetaArena
    public typealias DocumentMetaGraph = DocumentMetaArena
    public typealias DocumentItemGraph = DocumentItemArena
    public typealias DocumentGraph = DocumentArena & DocumentItemArena & DocumentMetaArena

    public struct DocumentMeta<Arena: DocumentMetaGraph> {
        let __packed: UInt64
        unowned let __graph: Arena

        var __index: Int { Int(__packed & 0x0000_00FF_FFFF_FFFF) }
        var _generation: UInt32 { UInt32(__packed >> 40) }
        var _index: Int { __index }
        var _arenaId: ObjectIdentifier { ObjectIdentifier(__graph) }

        public var region: String? {
            get { __graph.arenaOfDocumentMeta[__index].region }
            nonmutating set { __graph.arenaOfDocumentMeta[__index].region = newValue }
        }
        public var version: Int32? {
            get { __graph.arenaOfDocumentMeta[__index].version }
            nonmutating set { __graph.arenaOfDocumentMeta[__index].version = newValue }
        }
    }

    public struct DocumentItem<Arena: DocumentItemGraph> {
        let __packed: UInt64
        unowned let __graph: Arena

        var __index: Int { Int(__packed & 0x0000_00FF_FFFF_FFFF) }
        var _generation: UInt32 { UInt32(__packed >> 40) }
        var _index: Int { __index }
        var _arenaId: ObjectIdentifier { ObjectIdentifier(__graph) }

        public var sku: String? {
            get { __graph.arenaOfDocumentItem[__index].sku }
            nonmutating set { __graph.arenaOfDocumentItem[__index].sku = newValue }
        }
        public var qty: Int32? {
            get { __graph.arenaOfDocumentItem[__index].qty }
            nonmutating set { __graph.arenaOfDocumentItem[__index].qty = newValue }
        }
        public var price_minor: Int64? {
            get { __graph.arenaOfDocumentItem[__index].price_minor }
            nonmutating set { __graph.arenaOfDocumentItem[__index].price_minor = newValue }
        }
    }

    public struct Document<Arena: DocumentGraph> {
        let __packed: UInt64
        unowned let __graph: Arena

        var __index: Int { Int(__packed & 0x0000_00FF_FFFF_FFFF) }
        var _generation: UInt32 { UInt32(__packed >> 40) }
        var _index: Int { __index }
        var _arenaId: ObjectIdentifier { ObjectIdentifier(__graph) }

        public var id: String? {
            get { __graph.arenaOfDocument[__index].id }
            nonmutating set { __graph.arenaOfDocument[__index].id = newValue }
        }
        public var status: Int32? {
            get { __graph.arenaOfDocument[__index].status }
            nonmutating set { __graph.arenaOfDocument[__index].status = newValue }
        }
        public var meta: DocumentMeta<Arena>? {
            get {
                guard let _stored = __graph.arenaOfDocument[__index].meta else { return nil }
                return DocumentMeta(__packed: _stored, __graph: __graph)
            }
            nonmutating set { __graph.arenaOfDocument[__index].meta = newValue?.__packed }
        }
        public var items: [DocumentItem<Arena>] {
            get {
                return __graph.arenaOfDocument[__index].items.map { DocumentItem(__packed: $0, __graph: __graph) }
            }
            nonmutating set { __graph.arenaOfDocument[__index]._hasItems = true; __graph.arenaOfDocument[__index].items = newValue.map { $0.__packed } }
        }
        /// Whether `items` is present. An absent array reads as `[]`, like an empty one.
        public var hasItems: Bool { __graph.arenaOfDocument[__index]._hasItems || !__graph.arenaOfDocument[__index].items.isEmpty }
        /// Makes `items` absent (assigning an array, an empty one included, makes it present).
        public func clearItems() { __graph.arenaOfDocument[__index].items = []; __graph.arenaOfDocument[__index]._hasItems = false }
    }

    // ── Arena<Brand> ─────────────────────────────────────────────────────────────────
    //
    // Brand is a phantom type — declare an empty enum per arena scope:
    //
    //   enum MyBrand {}
    //   let arena = DocumentFrozenGraph.Arena<MyBrand>()
    //
    public class Arena<Brand>: DocumentMetaArena, DocumentItemArena, DocumentArena {
        public static var documentMetaTypeId: Int { 0 }
        public var arenaOfDocumentMeta: [DocumentMetaValues] = []
        public static var documentItemTypeId: Int { 1 }
        public var arenaOfDocumentItem: [DocumentItemValues] = []
        public static var documentTypeId: Int { 2 }
        public var arenaOfDocument: [DocumentValues] = []
        public init() {}

        var _dagrDepth = 0
        @inline(__always) func _dagrDepthEnter() throws {
            guard _dagrDepth < 128 else { throw ArenaRestoreError.tooDeep }
            _dagrDepth += 1
        }
        var _dagrPending: [(inout [Int: Int]) throws -> Void] = []
        func _dagrDrain(cache: inout [Int: Int]) throws {
            var i = 0
            while i < _dagrPending.count { let fill = _dagrPending[i]; i += 1; try fill(&cache) }
            _dagrPending.removeAll()
        }

        private var _root: UInt64? = nil
        public var root: Document<Arena<Brand>>? {
            get { _root.map { Document(__packed: $0, __graph: self) } }
            set { _root = newValue?.__packed }
        }
    }


}

extension DocumentFrozenGraph.Arena {
    public func newDocumentMeta(region: String? = nil, version: Int32? = nil) -> DocumentFrozenGraph.DocumentMeta<DocumentFrozenGraph.Arena<Brand>> {
        let _idx: Int
        _idx = arenaOfDocumentMeta.count
        arenaOfDocumentMeta.append(DocumentFrozenGraph.DocumentMetaValues(region: region, version: version))
        let _packed = UInt64(_idx)
        return DocumentFrozenGraph.DocumentMeta(__packed: _packed, __graph: self)
    }
}

extension DocumentFrozenGraph.Arena {
    public func newDocumentItem(sku: String? = nil, qty: Int32? = nil, price_minor: Int64? = nil) -> DocumentFrozenGraph.DocumentItem<DocumentFrozenGraph.Arena<Brand>> {
        let _idx: Int
        _idx = arenaOfDocumentItem.count
        arenaOfDocumentItem.append(DocumentFrozenGraph.DocumentItemValues(sku: sku, qty: qty, price_minor: price_minor))
        let _packed = UInt64(_idx)
        return DocumentFrozenGraph.DocumentItem(__packed: _packed, __graph: self)
    }
}

extension DocumentFrozenGraph.Arena {
    public func newDocument(id: String? = nil, status: Int32? = nil, meta: DocumentFrozenGraph.DocumentMeta<DocumentFrozenGraph.Arena<Brand>>? = nil, items: [DocumentFrozenGraph.DocumentItem<DocumentFrozenGraph.Arena<Brand>>] = []) -> DocumentFrozenGraph.Document<DocumentFrozenGraph.Arena<Brand>> {
        let _idx: Int
        _idx = arenaOfDocument.count
        arenaOfDocument.append(DocumentFrozenGraph.DocumentValues(id: id, status: status, meta: meta?.__packed, items: items.map { $0.__packed }))
        let _packed = UInt64(_idx)
        return DocumentFrozenGraph.Document(__packed: _packed, __graph: self)
    }
}

extension DocumentFrozenGraph.Arena {
    public func adopt<S: DocumentFrozenGraph.DocumentMetaGraph>(_ src: DocumentFrozenGraph.DocumentMeta<S>) throws -> DocumentFrozenGraph.DocumentMeta<DocumentFrozenGraph.Arena<Brand>> {
        var _seen = Set<UInt64>()
        return try _adopt(src, &_seen)
    }
    func _adopt<S: DocumentFrozenGraph.DocumentMetaGraph>(_ src: DocumentFrozenGraph.DocumentMeta<S>, _ _seen: inout Set<UInt64>) throws -> DocumentFrozenGraph.DocumentMeta<DocumentFrozenGraph.Arena<Brand>> {
        guard _seen.insert((UInt64(0) << 48) | UInt64(src._index)).inserted else { throw DagrError.cyclicAdopt }
        defer { _seen.remove((UInt64(0) << 48) | UInt64(src._index)) }
        return newDocumentMeta(region: src.region, version: src.version)
    }
}

extension DocumentFrozenGraph.Arena {
    public func adopt<S: DocumentFrozenGraph.DocumentItemGraph>(_ src: DocumentFrozenGraph.DocumentItem<S>) throws -> DocumentFrozenGraph.DocumentItem<DocumentFrozenGraph.Arena<Brand>> {
        var _seen = Set<UInt64>()
        return try _adopt(src, &_seen)
    }
    func _adopt<S: DocumentFrozenGraph.DocumentItemGraph>(_ src: DocumentFrozenGraph.DocumentItem<S>, _ _seen: inout Set<UInt64>) throws -> DocumentFrozenGraph.DocumentItem<DocumentFrozenGraph.Arena<Brand>> {
        guard _seen.insert((UInt64(1) << 48) | UInt64(src._index)).inserted else { throw DagrError.cyclicAdopt }
        defer { _seen.remove((UInt64(1) << 48) | UInt64(src._index)) }
        return newDocumentItem(sku: src.sku, qty: src.qty, price_minor: src.price_minor)
    }
}

extension DocumentFrozenGraph.Arena {
    public func adopt<S: DocumentFrozenGraph.DocumentGraph>(_ src: DocumentFrozenGraph.Document<S>) throws -> DocumentFrozenGraph.Document<DocumentFrozenGraph.Arena<Brand>> {
        var _seen = Set<UInt64>()
        return try _adopt(src, &_seen)
    }
    func _adopt<S: DocumentFrozenGraph.DocumentGraph>(_ src: DocumentFrozenGraph.Document<S>, _ _seen: inout Set<UInt64>) throws -> DocumentFrozenGraph.Document<DocumentFrozenGraph.Arena<Brand>> {
        guard _seen.insert((UInt64(2) << 48) | UInt64(src._index)).inserted else { throw DagrError.cyclicAdopt }
        defer { _seen.remove((UInt64(2) << 48) | UInt64(src._index)) }
        let _n = newDocument(id: src.id, status: src.status, meta: try src.meta.map { try _adopt($0, &_seen) }, items: try src.items.map { try _adopt($0, &_seen) })
        if !src.hasItems { _n.clearItems() }
        return _n
    }
}

extension DocumentFrozenGraph.DocumentMeta: CustomStringConvertible {
    public var description: String {
        var visited = Set<NodeKey>()
        return buildDescription(visited: &visited)
    }

    func buildDescription(visited: inout Set<NodeKey>) -> String {
        let __nodeKey = NodeKey(arena: _arenaId, typeId: Arena.documentMetaTypeId, index: __index)
        guard !visited.contains(__nodeKey) else { return "DocumentMeta@\(__index)" }
        visited.insert(__nodeKey)
        let regionStr = region.map { "\"\($0)\"" } ?? "nil"
        let versionStr = String(describing: version)
        return "DocumentMeta@\(__index) { region: \(regionStr), version: \(versionStr) }"
    }
}

extension DocumentFrozenGraph.DocumentItem: CustomStringConvertible {
    public var description: String {
        var visited = Set<NodeKey>()
        return buildDescription(visited: &visited)
    }

    func buildDescription(visited: inout Set<NodeKey>) -> String {
        let __nodeKey = NodeKey(arena: _arenaId, typeId: Arena.documentItemTypeId, index: __index)
        guard !visited.contains(__nodeKey) else { return "DocumentItem@\(__index)" }
        visited.insert(__nodeKey)
        let skuStr = sku.map { "\"\($0)\"" } ?? "nil"
        let qtyStr = String(describing: qty)
        let price_minorStr = String(describing: price_minor)
        return "DocumentItem@\(__index) { sku: \(skuStr), qty: \(qtyStr), price_minor: \(price_minorStr) }"
    }
}

extension DocumentFrozenGraph.Document: CustomStringConvertible {
    public var description: String {
        var visited = Set<NodeKey>()
        return buildDescription(visited: &visited)
    }

    func buildDescription(visited: inout Set<NodeKey>) -> String {
        let __nodeKey = NodeKey(arena: _arenaId, typeId: Arena.documentTypeId, index: __index)
        guard !visited.contains(__nodeKey) else { return "Document@\(__index)" }
        visited.insert(__nodeKey)
        let idStr = id.map { "\"\($0)\"" } ?? "nil"
        let statusStr = String(describing: status)
        let metaStr = meta.map { $0.buildDescription(visited: &visited) } ?? "nil"
        let itemsStr = "[" + items.map { $0.buildDescription(visited: &visited) }.joined(separator: ", ") + "]"
        return "Document@\(__index) { id: \(idStr), status: \(statusStr), meta: \(metaStr), items: \(itemsStr) }"
    }
}

extension DocumentFrozenGraph.DocumentMeta: Hashable {
    public func hash(into hasher: inout Hasher) {
        var visited = Set<NodeKey>()
        hashInto(hasher: &hasher, visited: &visited)
    }

    func hashInto(hasher: inout Hasher, visited: inout Set<NodeKey>) {
        let __nodeKey = NodeKey(arena: _arenaId, typeId: Arena.documentMetaTypeId, index: __index)
        guard !visited.contains(__nodeKey) else { return }
        visited.insert(__nodeKey)
        hasher.combine(region)
        hasher.combine(version)
    }
}

extension DocumentFrozenGraph.DocumentItem: Hashable {
    public func hash(into hasher: inout Hasher) {
        var visited = Set<NodeKey>()
        hashInto(hasher: &hasher, visited: &visited)
    }

    func hashInto(hasher: inout Hasher, visited: inout Set<NodeKey>) {
        let __nodeKey = NodeKey(arena: _arenaId, typeId: Arena.documentItemTypeId, index: __index)
        guard !visited.contains(__nodeKey) else { return }
        visited.insert(__nodeKey)
        hasher.combine(sku)
        hasher.combine(qty)
        hasher.combine(price_minor)
    }
}

extension DocumentFrozenGraph.Document: Hashable {
    public func hash(into hasher: inout Hasher) {
        var visited = Set<NodeKey>()
        hashInto(hasher: &hasher, visited: &visited)
    }

    func hashInto(hasher: inout Hasher, visited: inout Set<NodeKey>) {
        let __nodeKey = NodeKey(arena: _arenaId, typeId: Arena.documentTypeId, index: __index)
        guard !visited.contains(__nodeKey) else { return }
        visited.insert(__nodeKey)
        hasher.combine(id)
        hasher.combine(status)
        meta?.hashInto(hasher: &hasher, visited: &visited)
        for item in items { item.hashInto(hasher: &hasher, visited: &visited) }
    }
}

extension DocumentFrozenGraph.DocumentMeta: Equatable {
    public static func == (lhs: Self, rhs: Self) -> Bool {
        var visited = Set<ArenaPair>()
        return lhs.cycleAwareEquals(other: rhs, visited: &visited)
    }

    func cycleAwareEquals(other: Self, visited: inout Set<ArenaPair>) -> Bool {
        let pair = ArenaPair(
            leftArena: _arenaId, leftTypeId: Arena.documentMetaTypeId, leftIndex: __index,
            rightArena: other._arenaId, rightTypeId: Arena.documentMetaTypeId, rightIndex: other.__index
        )
        guard !visited.contains(pair) else { return true }
        visited.insert(pair)
        guard self.region == other.region else { return false }
        guard self.version == other.version else { return false }
        return true
    }
}

extension DocumentFrozenGraph.DocumentMeta {
    public static func == <OtherArena: DocumentFrozenGraph.DocumentMetaGraph>(lhs: Self, rhs: DocumentFrozenGraph.DocumentMeta<OtherArena>) -> Bool {
        var visited = Set<ArenaPair>()
        return lhs.cycleAwareEqualsAny(other: rhs, visited: &visited)
    }

    public static func != <OtherArena: DocumentFrozenGraph.DocumentMetaGraph>(lhs: Self, rhs: DocumentFrozenGraph.DocumentMeta<OtherArena>) -> Bool {
        return !(lhs == rhs)
    }

    func cycleAwareEqualsAny<OtherArena: DocumentFrozenGraph.DocumentMetaGraph>(
        other: DocumentFrozenGraph.DocumentMeta<OtherArena>,
        visited: inout Set<ArenaPair>
    ) -> Bool {
        let pair = ArenaPair(
            leftArena: _arenaId, leftTypeId: Arena.documentMetaTypeId, leftIndex: __index,
            rightArena: other._arenaId, rightTypeId: OtherArena.documentMetaTypeId, rightIndex: other.__index
        )
        guard !visited.contains(pair) else { return true }
        visited.insert(pair)
        guard self.region == other.region else { return false }
        guard self.version == other.version else { return false }
        return true
    }
}

extension DocumentFrozenGraph.DocumentItem: Equatable {
    public static func == (lhs: Self, rhs: Self) -> Bool {
        var visited = Set<ArenaPair>()
        return lhs.cycleAwareEquals(other: rhs, visited: &visited)
    }

    func cycleAwareEquals(other: Self, visited: inout Set<ArenaPair>) -> Bool {
        let pair = ArenaPair(
            leftArena: _arenaId, leftTypeId: Arena.documentItemTypeId, leftIndex: __index,
            rightArena: other._arenaId, rightTypeId: Arena.documentItemTypeId, rightIndex: other.__index
        )
        guard !visited.contains(pair) else { return true }
        visited.insert(pair)
        guard self.sku == other.sku else { return false }
        guard self.qty == other.qty else { return false }
        guard self.price_minor == other.price_minor else { return false }
        return true
    }
}

extension DocumentFrozenGraph.DocumentItem {
    public static func == <OtherArena: DocumentFrozenGraph.DocumentItemGraph>(lhs: Self, rhs: DocumentFrozenGraph.DocumentItem<OtherArena>) -> Bool {
        var visited = Set<ArenaPair>()
        return lhs.cycleAwareEqualsAny(other: rhs, visited: &visited)
    }

    public static func != <OtherArena: DocumentFrozenGraph.DocumentItemGraph>(lhs: Self, rhs: DocumentFrozenGraph.DocumentItem<OtherArena>) -> Bool {
        return !(lhs == rhs)
    }

    func cycleAwareEqualsAny<OtherArena: DocumentFrozenGraph.DocumentItemGraph>(
        other: DocumentFrozenGraph.DocumentItem<OtherArena>,
        visited: inout Set<ArenaPair>
    ) -> Bool {
        let pair = ArenaPair(
            leftArena: _arenaId, leftTypeId: Arena.documentItemTypeId, leftIndex: __index,
            rightArena: other._arenaId, rightTypeId: OtherArena.documentItemTypeId, rightIndex: other.__index
        )
        guard !visited.contains(pair) else { return true }
        visited.insert(pair)
        guard self.sku == other.sku else { return false }
        guard self.qty == other.qty else { return false }
        guard self.price_minor == other.price_minor else { return false }
        return true
    }
}

extension DocumentFrozenGraph.Document: Equatable {
    public static func == (lhs: Self, rhs: Self) -> Bool {
        var visited = Set<ArenaPair>()
        return lhs.cycleAwareEquals(other: rhs, visited: &visited)
    }

    func cycleAwareEquals(other: Self, visited: inout Set<ArenaPair>) -> Bool {
        let pair = ArenaPair(
            leftArena: _arenaId, leftTypeId: Arena.documentTypeId, leftIndex: __index,
            rightArena: other._arenaId, rightTypeId: Arena.documentTypeId, rightIndex: other.__index
        )
        guard !visited.contains(pair) else { return true }
        visited.insert(pair)
        guard self.id == other.id else { return false }
        guard self.status == other.status else { return false }
        switch (self.meta, other.meta) {
        case (.none, .none): break
        case (.some(let a), .some(let b)):
            guard a.cycleAwareEquals(other: b, visited: &visited) else { return false }
        default: return false
        }
        let _aitems = self.items, _bitems = other.items
        guard _aitems.count == _bitems.count else { return false }
        guard zip(_aitems, _bitems).allSatisfy({ a, b in a.cycleAwareEquals(other: b, visited: &visited) }) else { return false }
        return true
    }
}

extension DocumentFrozenGraph.Document {
    public static func == <OtherArena: DocumentFrozenGraph.DocumentGraph>(lhs: Self, rhs: DocumentFrozenGraph.Document<OtherArena>) -> Bool {
        var visited = Set<ArenaPair>()
        return lhs.cycleAwareEqualsAny(other: rhs, visited: &visited)
    }

    public static func != <OtherArena: DocumentFrozenGraph.DocumentGraph>(lhs: Self, rhs: DocumentFrozenGraph.Document<OtherArena>) -> Bool {
        return !(lhs == rhs)
    }

    func cycleAwareEqualsAny<OtherArena: DocumentFrozenGraph.DocumentGraph>(
        other: DocumentFrozenGraph.Document<OtherArena>,
        visited: inout Set<ArenaPair>
    ) -> Bool {
        let pair = ArenaPair(
            leftArena: _arenaId, leftTypeId: Arena.documentTypeId, leftIndex: __index,
            rightArena: other._arenaId, rightTypeId: OtherArena.documentTypeId, rightIndex: other.__index
        )
        guard !visited.contains(pair) else { return true }
        visited.insert(pair)
        guard self.id == other.id else { return false }
        guard self.status == other.status else { return false }
        switch (self.meta, other.meta) {
        case (.none, .none): break
        case (.some(let a), .some(let b)):
            guard a.cycleAwareEqualsAny(other: b, visited: &visited) else { return false }
        default: return false
        }
        let _aitems = self.items, _bitems = other.items
        guard _aitems.count == _bitems.count else { return false }
        guard zip(_aitems, _bitems).allSatisfy({ a, b in a.cycleAwareEqualsAny(other: b, visited: &visited) }) else { return false }
        return true
    }
}

extension DocumentFrozenGraph.DocumentMeta: ArenaNodeHandle {}
extension DocumentFrozenGraph.DocumentMeta: ArenaGraphStorable {
    var cycleIdentifier: ArenaCycleIdntifier {
        .init(nodeTypeId: Arena.documentMetaTypeId, nodeIndex: __index)
    }

    public func store(with builder: any ArenaBuilder) throws -> BufferOffset {
        if let offset = try builder.beginStoring(nodeId: cycleIdentifier) {
            return offset
        }
        let _regionValueOffset = try self.region?.store(with: builder)
        _ = try self.version?.store(with: builder)
        _ = try _regionValueOffset?.storeForwardPointer(with: builder)
        var _nilByte: UInt8 = 0
        if self.region != nil { _nilByte |= 1 }
        if self.version != nil { _nilByte |= 2 }
        _ = try builder.store(number: _nilByte)
        let offset = builder.cursor
        try builder.finishStoring(nodeId: cycleIdentifier, offset: offset)
        return offset
    }

    public func storePacked(with builder: any ArenaBuilder) throws -> PackedStoreResult {
        let before = try builder.beginPackedStoring(nodeId: cycleIdentifier)
        let _versionPackedResult = try self.version?.storePacked(with: builder)
        _ = try self.region?.storePacked(with: builder)
        var _encByte: UInt8 = 0
        if _versionPackedResult?.isRaw ?? false { _encByte |= 1 }
        _ = try builder.store(number: _encByte)
        var _nilByte: UInt8 = 0
        if self.region != nil { _nilByte |= 1 }
        if self.version != nil { _nilByte |= 2 }
        _ = try builder.store(number: _nilByte)
        _ = try builder.storeAsLEB(value: builder.cursor.value - before.value)
        return builder.finishPackedStoring(nodeId: cycleIdentifier)
    }
}

extension DocumentFrozenGraph.DocumentItem: ArenaNodeHandle {}
extension DocumentFrozenGraph.DocumentItem: ArenaGraphStorable {
    var cycleIdentifier: ArenaCycleIdntifier {
        .init(nodeTypeId: Arena.documentItemTypeId, nodeIndex: __index)
    }

    public func store(with builder: any ArenaBuilder) throws -> BufferOffset {
        if let offset = try builder.beginStoring(nodeId: cycleIdentifier) {
            return offset
        }
        let _skuValueOffset = try self.sku?.store(with: builder)
        _ = try self.price_minor?.store(with: builder)
        _ = try self.qty?.store(with: builder)
        _ = try _skuValueOffset?.storeForwardPointer(with: builder)
        var _nilByte: UInt8 = 0
        if self.sku != nil { _nilByte |= 1 }
        if self.qty != nil { _nilByte |= 2 }
        if self.price_minor != nil { _nilByte |= 4 }
        _ = try builder.store(number: _nilByte)
        let offset = builder.cursor
        try builder.finishStoring(nodeId: cycleIdentifier, offset: offset)
        return offset
    }

    public func storePacked(with builder: any ArenaBuilder) throws -> PackedStoreResult {
        let before = try builder.beginPackedStoring(nodeId: cycleIdentifier)
        let _price_minorPackedResult = try self.price_minor?.storePacked(with: builder)
        let _qtyPackedResult = try self.qty?.storePacked(with: builder)
        _ = try self.sku?.storePacked(with: builder)
        var _encByte: UInt8 = 0
        if _qtyPackedResult?.isRaw ?? false { _encByte |= 1 }
        if _price_minorPackedResult?.isRaw ?? false { _encByte |= 2 }
        _ = try builder.store(number: _encByte)
        var _nilByte: UInt8 = 0
        if self.sku != nil { _nilByte |= 1 }
        if self.qty != nil { _nilByte |= 2 }
        if self.price_minor != nil { _nilByte |= 4 }
        _ = try builder.store(number: _nilByte)
        _ = try builder.storeAsLEB(value: builder.cursor.value - before.value)
        return builder.finishPackedStoring(nodeId: cycleIdentifier)
    }
}

extension DocumentFrozenGraph.Document: ArenaNodeHandle {}
extension DocumentFrozenGraph.Document: ArenaGraphStorable {
    var cycleIdentifier: ArenaCycleIdntifier {
        .init(nodeTypeId: Arena.documentTypeId, nodeIndex: __index)
    }

    public func store(with builder: any ArenaBuilder) throws -> BufferOffset {
        if let offset = try builder.beginStoring(nodeId: cycleIdentifier) {
            return offset
        }
        let _itemsValueOffset: BufferOffset? = try !self.hasItems ? nil : self.items.store(with: builder)
        let _metaValueOffset = try self.meta?.store(with: builder)
        let _idValueOffset = try self.id?.store(with: builder)
        _ = try _itemsValueOffset?.storeForwardPointer(with: builder)
        _ = try _metaValueOffset?.storeBidirectionalPointer(with: builder)
        _ = try self.status?.store(with: builder)
        _ = try _idValueOffset?.storeForwardPointer(with: builder)
        var _nilByte: UInt8 = 0
        if self.id != nil { _nilByte |= 1 }
        if self.status != nil { _nilByte |= 2 }
        if self.meta != nil { _nilByte |= 4 }
        if self.hasItems { _nilByte |= 8 }
        _ = try builder.store(number: _nilByte)
        let offset = builder.cursor
        try builder.finishStoring(nodeId: cycleIdentifier, offset: offset)
        return offset
    }

    public func storePacked(with builder: any ArenaBuilder) throws -> PackedStoreResult {
        let before = try builder.beginPackedStoring(nodeId: cycleIdentifier)
        if self.hasItems {
            _ = try self.items.storePacked(with: builder)
        }
        _ = try self.meta?.storePacked(with: builder)
        let _statusPackedResult = try self.status?.storePacked(with: builder)
        _ = try self.id?.storePacked(with: builder)
        var _encByte: UInt8 = 0
        if _statusPackedResult?.isRaw ?? false { _encByte |= 1 }
        _ = try builder.store(number: _encByte)
        var _nilByte: UInt8 = 0
        if self.id != nil { _nilByte |= 1 }
        if self.status != nil { _nilByte |= 2 }
        if self.meta != nil { _nilByte |= 4 }
        if self.hasItems { _nilByte |= 8 }
        _ = try builder.store(number: _nilByte)
        _ = try builder.storeAsLEB(value: builder.cursor.value - before.value)
        return builder.finishPackedStoring(nodeId: cycleIdentifier)
    }
}

extension DocumentFrozenGraph.Arena {
    /// `alignmentOffset`: the number of bytes that will precede this buffer in whatever
    /// carries it (spec 12 §14) — its aligned arrays then land on their boundary in the
    /// envelope's frame. 0 is a buffer that stands on its own.
    public func toData(alignmentOffset: Int = 0) throws -> Foundation.Data {
        guard let root = root else { return Foundation.Data() }
        let builder = DataArenaBuilder()
        builder.alignmentOffset = alignmentOffset
        let rootOffset = try root.store(with: builder)
        _ = try builder.storeAsLEB(value: (builder.cursor.value - rootOffset.value) << 2)
        return builder.makeData
    }

    /// Build the finished buffer (body, alignment, framing) into a caller-owned builder, so an
    /// encode loop reuses one buffer and its dedup tables. Start from a fresh or `reset()`
    /// builder; returns the buffer length, the bytes are `builder.recordBytes` (a view) or
    /// `builder.makeData` (a copy). An empty arena writes nothing.
    @discardableResult
    public func write(into builder: DataArenaBuilder) throws -> Int {
        guard let root = root else { return 0 }
        let rootOffset = try root.store(with: builder)
        _ = try builder.storeAsLEB(value: (builder.cursor.value - rootOffset.value) << 2)
        return Int(builder.cursor.value)
    }

    /// Like `toData()`, but with an explicit `maxSize` that sets the back-reference
    /// placeholder width (2 MiB -> 4 B, 1024 -> 2 B). Must match across producers.
    public func toData(maxSize: UInt64, alignmentOffset: Int = 0) throws -> Foundation.Data {
        guard let root = root else { return Foundation.Data() }
        let builder = DataArenaBuilder(maxSize: maxSize)
        builder.alignmentOffset = alignmentOffset
        let rootOffset = try root.store(with: builder)
        _ = try builder.storeAsLEB(value: (builder.cursor.value - rootOffset.value) << 2)
        return builder.makeData
    }

    public static func restore(from data: Foundation.Data) throws -> DocumentFrozenGraph.Arena<Brand> {
        guard !data.isEmpty else { return DocumentFrozenGraph.Arena<Brand>() }
        let arena = DocumentFrozenGraph.Arena<Brand>()
        let (framing, lebLen) = try restoreLEB(from: data, at: 0)
        guard (framing & 1) == 0 else { throw ArenaRestoreError.missingHeader }
        guard ((framing >> 1) & 1) == 0 else { throw ArenaRestoreError.invalidFraming }
        let rootStart = lebLen + Int(framing >> 2)
        var cache = [Int: Int]()
        arena.root = try arena._restoreDocument(from: data, at: rootStart, cache: &cache)
        try arena._dagrDrain(cache: &cache)
        return arena
    }

    private func _restoreDocumentMeta(from data: Foundation.Data, at start: Int, cache: inout [Int: Int]) throws -> DocumentFrozenGraph.DocumentMeta<DocumentFrozenGraph.Arena<Brand>> {
        if let idx = cache[start] { return DocumentFrozenGraph.DocumentMeta(__packed: UInt64(idx), __graph: self) }
        let idx = arenaOfDocumentMeta.count
        cache[start] = idx
        arenaOfDocumentMeta.append(DocumentFrozenGraph.DocumentMetaValues())
        _dagrPending.append { [unowned self] cache in try self._fillDocumentMeta(from: data, at: start, idx: idx, cache: &cache) }
        return DocumentFrozenGraph.DocumentMeta(__packed: UInt64(idx), __graph: self)
    }

    private func _fillDocumentMeta(from data: Foundation.Data, at start: Int, idx: Int, cache: inout [Int: Int]) throws {
        try _dagrDepthEnter(); defer { _dagrDepth -= 1 }   // a node value: one level (spec/48)
        var values = DocumentFrozenGraph.DocumentMetaValues()
        let _obs0 = start + 0 < data.count ? data[start + 0] : UInt8(0)
        var _cur = start + 1
        if _obs0 & 1 != 0 {
            let (_fwd_region, _fwdB_region) = try readV62(from: data, at: _cur)
            _cur += _fwdB_region
            values.region = try String.restore(from: data, at: _cur + Int(_fwd_region))
        }
        if _obs0 & 2 != 0 {
            values.version = try Int32.restore(from: data, at: _cur)
            _cur += 4
        }
        arenaOfDocumentMeta[idx] = values
    }

    private func _restoreDocumentMetaFrozenPacked(from data: Foundation.Data, at start: Int, cache: inout [Int: Int]) throws -> DocumentFrozenGraph.DocumentMeta<DocumentFrozenGraph.Arena<Brand>> {
        if let idx = cache[start] { return DocumentFrozenGraph.DocumentMeta(__packed: UInt64(idx), __graph: self) }
        try _dagrDepthEnter(); defer { _dagrDepth -= 1 }   // a node value: one level (spec/48)
        let idx = arenaOfDocumentMeta.count
        cache[start] = idx
        arenaOfDocumentMeta.append(DocumentFrozenGraph.DocumentMetaValues())
        var values = DocumentFrozenGraph.DocumentMetaValues()
        let (_, _blB) = try restoreLEB(from: data, at: start)
        var _cur = start + _blB
        let _obs0 = _cur + 0 < data.count ? data[_cur + 0] : UInt8(0)
        _cur += 1
        let _ebs0 = _cur + 0 < data.count ? data[_cur + 0] : UInt8(0)
        _cur += 1
        if _obs0 & 1 != 0 {
            let (_sv_region, _sb_region) = try restoreLEB(from: data, at: _cur); _cur += _sb_region
            values.region = try _dagrStrictUTF8(data[_cur..<(_cur + Int(_sv_region))])
            _cur += Int(_sv_region)
        }
        if _obs0 & 2 != 0 {
            if _ebs0 & 1 != 0 {
                values.version = try Int32.restore(from: data, at: _cur); _cur += 4
            } else {
                let (_lv_version, _lb_version) = try restoreLEB(from: data, at: _cur)
                values.version = Int32(_lv_version.fromZigZag); _cur += _lb_version
            }
        }
        arenaOfDocumentMeta[idx] = values
        return DocumentFrozenGraph.DocumentMeta(__packed: UInt64(idx), __graph: self)
    }

    private func _restoreDocumentItem(from data: Foundation.Data, at start: Int, cache: inout [Int: Int]) throws -> DocumentFrozenGraph.DocumentItem<DocumentFrozenGraph.Arena<Brand>> {
        if let idx = cache[start] { return DocumentFrozenGraph.DocumentItem(__packed: UInt64(idx), __graph: self) }
        let idx = arenaOfDocumentItem.count
        cache[start] = idx
        arenaOfDocumentItem.append(DocumentFrozenGraph.DocumentItemValues())
        _dagrPending.append { [unowned self] cache in try self._fillDocumentItem(from: data, at: start, idx: idx, cache: &cache) }
        return DocumentFrozenGraph.DocumentItem(__packed: UInt64(idx), __graph: self)
    }

    private func _fillDocumentItem(from data: Foundation.Data, at start: Int, idx: Int, cache: inout [Int: Int]) throws {
        try _dagrDepthEnter(); defer { _dagrDepth -= 1 }   // a node value: one level (spec/48)
        var values = DocumentFrozenGraph.DocumentItemValues()
        let _obs0 = start + 0 < data.count ? data[start + 0] : UInt8(0)
        var _cur = start + 1
        if _obs0 & 1 != 0 {
            let (_fwd_sku, _fwdB_sku) = try readV62(from: data, at: _cur)
            _cur += _fwdB_sku
            values.sku = try String.restore(from: data, at: _cur + Int(_fwd_sku))
        }
        if _obs0 & 2 != 0 {
            values.qty = try Int32.restore(from: data, at: _cur)
            _cur += 4
        }
        if _obs0 & 4 != 0 {
            values.price_minor = try Int64.restore(from: data, at: _cur)
            _cur += 8
        }
        arenaOfDocumentItem[idx] = values
    }

    private func _restoreDocumentItemFrozenPacked(from data: Foundation.Data, at start: Int, cache: inout [Int: Int]) throws -> DocumentFrozenGraph.DocumentItem<DocumentFrozenGraph.Arena<Brand>> {
        if let idx = cache[start] { return DocumentFrozenGraph.DocumentItem(__packed: UInt64(idx), __graph: self) }
        try _dagrDepthEnter(); defer { _dagrDepth -= 1 }   // a node value: one level (spec/48)
        let idx = arenaOfDocumentItem.count
        cache[start] = idx
        arenaOfDocumentItem.append(DocumentFrozenGraph.DocumentItemValues())
        var values = DocumentFrozenGraph.DocumentItemValues()
        let (_, _blB) = try restoreLEB(from: data, at: start)
        var _cur = start + _blB
        let _obs0 = _cur + 0 < data.count ? data[_cur + 0] : UInt8(0)
        _cur += 1
        let _ebs0 = _cur + 0 < data.count ? data[_cur + 0] : UInt8(0)
        _cur += 1
        if _obs0 & 1 != 0 {
            let (_sv_sku, _sb_sku) = try restoreLEB(from: data, at: _cur); _cur += _sb_sku
            values.sku = try _dagrStrictUTF8(data[_cur..<(_cur + Int(_sv_sku))])
            _cur += Int(_sv_sku)
        }
        if _obs0 & 2 != 0 {
            if _ebs0 & 1 != 0 {
                values.qty = try Int32.restore(from: data, at: _cur); _cur += 4
            } else {
                let (_lv_qty, _lb_qty) = try restoreLEB(from: data, at: _cur)
                values.qty = Int32(_lv_qty.fromZigZag); _cur += _lb_qty
            }
        }
        if _obs0 & 4 != 0 {
            if _ebs0 & 2 != 0 {
                values.price_minor = try Int64.restore(from: data, at: _cur); _cur += 8
            } else {
                let (_lv_price_minor, _lb_price_minor) = try restoreLEB(from: data, at: _cur)
                values.price_minor = Int64(_lv_price_minor.fromZigZag); _cur += _lb_price_minor
            }
        }
        arenaOfDocumentItem[idx] = values
        return DocumentFrozenGraph.DocumentItem(__packed: UInt64(idx), __graph: self)
    }

    private func _restoreDocument(from data: Foundation.Data, at start: Int, cache: inout [Int: Int]) throws -> DocumentFrozenGraph.Document<DocumentFrozenGraph.Arena<Brand>> {
        if let idx = cache[start] { return DocumentFrozenGraph.Document(__packed: UInt64(idx), __graph: self) }
        let idx = arenaOfDocument.count
        cache[start] = idx
        arenaOfDocument.append(DocumentFrozenGraph.DocumentValues())
        _dagrPending.append { [unowned self] cache in try self._fillDocument(from: data, at: start, idx: idx, cache: &cache) }
        return DocumentFrozenGraph.Document(__packed: UInt64(idx), __graph: self)
    }

    private func _fillDocument(from data: Foundation.Data, at start: Int, idx: Int, cache: inout [Int: Int]) throws {
        try _dagrDepthEnter(); defer { _dagrDepth -= 1 }   // a node value: one level (spec/48)
        var values = DocumentFrozenGraph.DocumentValues()
        values._hasItems = false
        let _obs0 = start + 0 < data.count ? data[start + 0] : UInt8(0)
        var _cur = start + 1
        if _obs0 & 1 != 0 {
            let (_fwd_id, _fwdB_id) = try readV62(from: data, at: _cur)
            _cur += _fwdB_id
            values.id = try String.restore(from: data, at: _cur + Int(_fwd_id))
        }
        if _obs0 & 2 != 0 {
            values.status = try Int32.restore(from: data, at: _cur)
            _cur += 4
        }
        if _obs0 & 4 != 0 {
            let (_bd_meta, _bdb_meta) = try readZigZagV62(from: data, at: _cur)
            _cur += _bdb_meta
            values.meta = try _restoreDocumentMeta(from: data, at: _cur + _bd_meta, cache: &cache).__packed
        }
        if _obs0 & 8 != 0 {
            let (_fwd_items, _fwdB_items) = try readV62(from: data, at: _cur)
            _cur += _fwdB_items
            let (_h_items, _hl_items) = try restoreLEB(from: data, at: _cur + Int(_fwd_items))
            let _cnt_items = Int(_h_items >> 2); let _wc_items = Int(_h_items & 3)
            let _es_items = [1,2,4,8][_wc_items]
            let _base_items = _cur + Int(_fwd_items) + _hl_items + _cnt_items * _es_items
            var _arr_items = [UInt64]()
            for _k_items in 0..<_cnt_items {
                let _ep_items = _cur + Int(_fwd_items) + _hl_items + _k_items * _es_items
                let _ro_items = try readSignedRelOffset(from: data, at: _ep_items, size: _es_items)
                if _ro_items != 0 {
                    _arr_items.append(try _restoreDocumentItem(from: data, at: _base_items + Int(_ro_items) - 1, cache: &cache).__packed)
                }
            }
            values._hasItems = true; values.items = _arr_items
        }
        arenaOfDocument[idx] = values
    }

    private func _restoreDocumentFrozenPacked(from data: Foundation.Data, at start: Int, cache: inout [Int: Int]) throws -> DocumentFrozenGraph.Document<DocumentFrozenGraph.Arena<Brand>> {
        if let idx = cache[start] { return DocumentFrozenGraph.Document(__packed: UInt64(idx), __graph: self) }
        try _dagrDepthEnter(); defer { _dagrDepth -= 1 }   // a node value: one level (spec/48)
        let idx = arenaOfDocument.count
        cache[start] = idx
        arenaOfDocument.append(DocumentFrozenGraph.DocumentValues())
        var values = DocumentFrozenGraph.DocumentValues()
        values._hasItems = false
        let (_, _blB) = try restoreLEB(from: data, at: start)
        var _cur = start + _blB
        let _obs0 = _cur + 0 < data.count ? data[_cur + 0] : UInt8(0)
        _cur += 1
        let _ebs0 = _cur + 0 < data.count ? data[_cur + 0] : UInt8(0)
        _cur += 1
        if _obs0 & 1 != 0 {
            let (_sv_id, _sb_id) = try restoreLEB(from: data, at: _cur); _cur += _sb_id
            values.id = try _dagrStrictUTF8(data[_cur..<(_cur + Int(_sv_id))])
            _cur += Int(_sv_id)
        }
        if _obs0 & 2 != 0 {
            if _ebs0 & 1 != 0 {
                values.status = try Int32.restore(from: data, at: _cur); _cur += 4
            } else {
                let (_lv_status, _lb_status) = try restoreLEB(from: data, at: _cur)
                values.status = Int32(_lv_status.fromZigZag); _cur += _lb_status
            }
        }
        if _obs0 & 4 != 0 {
            let (_bl_meta, _blB_meta) = try restoreLEB(from: data, at: _cur)
            values.meta = try _restoreDocumentMetaFrozenPacked(from: data, at: _cur, cache: &cache).__packed
            _cur += _blB_meta + Int(_bl_meta)
        }
        if _obs0 & 8 != 0 {
            let (_bbl_items, _bblB_items) = try restoreLEB(from: data, at: _cur)
            let _bend_items = _cur + _bblB_items + Int(_bbl_items)
            _cur += _bblB_items
            let (_cnt_items, _cntB_items) = try restoreLEB(from: data, at: _cur)
            _cur += _cntB_items
            var _arr_items = [UInt64]()
            for _ in 0..<Int(_cnt_items) {
                let (_el_bl_items, _el_blB_items) = try restoreLEB(from: data, at: _cur)
                _arr_items.append(try _restoreDocumentItemFrozenPacked(from: data, at: _cur, cache: &cache).__packed)
                _cur += _el_blB_items + Int(_el_bl_items)
            }
            values._hasItems = true; values.items = _arr_items
            _cur = _bend_items
        }
        arenaOfDocument[idx] = values
        return DocumentFrozenGraph.Document(__packed: UInt64(idx), __graph: self)
    }

}
