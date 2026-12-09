import Foundation

public enum StringsFrozenPackedGraph {
    public struct StringsValues {
        public var items: [String] = []
        public var _hasItems: Bool = true
    }

    public protocol StringsArena: AnyObject {
        static var stringsTypeId: Int { get }
        var arenaOfStrings: [StringsValues] { get set }
    }

    public typealias StringsFrozenPackedGraphGraph = StringsArena
    public typealias StringsGraph = StringsArena

    public struct Strings<Arena: StringsGraph> {
        let __packed: UInt64
        unowned let __graph: Arena

        var __index: Int { Int(__packed & 0x0000_00FF_FFFF_FFFF) }
        var _generation: UInt32 { UInt32(__packed >> 40) }
        var _index: Int { __index }
        var _arenaId: ObjectIdentifier { ObjectIdentifier(__graph) }

        public var items: [String] {
            get { __graph.arenaOfStrings[__index].items }
            nonmutating set { __graph.arenaOfStrings[__index]._hasItems = true; __graph.arenaOfStrings[__index].items = newValue }
        }
        /// Whether `items` is present. An absent array reads as `[]`, like an empty one.
        public var hasItems: Bool { __graph.arenaOfStrings[__index]._hasItems || !__graph.arenaOfStrings[__index].items.isEmpty }
        /// Makes `items` absent (assigning an array, an empty one included, makes it present).
        public func clearItems() { __graph.arenaOfStrings[__index].items = []; __graph.arenaOfStrings[__index]._hasItems = false }
    }

    // ── Arena<Brand> ─────────────────────────────────────────────────────────────────
    //
    // Brand is a phantom type — declare an empty enum per arena scope:
    //
    //   enum MyBrand {}
    //   let arena = StringsFrozenPackedGraph.Arena<MyBrand>()
    //
    public class Arena<Brand>: StringsArena {
        public static var stringsTypeId: Int { 0 }
        public var arenaOfStrings: [StringsValues] = []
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
        public var root: Strings<Arena<Brand>>? {
            get { _root.map { Strings(__packed: $0, __graph: self) } }
            set { _root = newValue?.__packed }
        }
    }


}

extension StringsFrozenPackedGraph.Arena {
    public func newStrings(items: [String] = []) -> StringsFrozenPackedGraph.Strings<StringsFrozenPackedGraph.Arena<Brand>> {
        let _idx: Int
        _idx = arenaOfStrings.count
        arenaOfStrings.append(StringsFrozenPackedGraph.StringsValues(items: items))
        let _packed = UInt64(_idx)
        return StringsFrozenPackedGraph.Strings(__packed: _packed, __graph: self)
    }
}

extension StringsFrozenPackedGraph.Arena {
    public func adopt<S: StringsFrozenPackedGraph.StringsGraph>(_ src: StringsFrozenPackedGraph.Strings<S>) throws -> StringsFrozenPackedGraph.Strings<StringsFrozenPackedGraph.Arena<Brand>> {
        var _seen = Set<UInt64>()
        return try _adopt(src, &_seen)
    }
    func _adopt<S: StringsFrozenPackedGraph.StringsGraph>(_ src: StringsFrozenPackedGraph.Strings<S>, _ _seen: inout Set<UInt64>) throws -> StringsFrozenPackedGraph.Strings<StringsFrozenPackedGraph.Arena<Brand>> {
        guard _seen.insert((UInt64(0) << 48) | UInt64(src._index)).inserted else { throw DagrError.cyclicAdopt }
        defer { _seen.remove((UInt64(0) << 48) | UInt64(src._index)) }
        let _n = newStrings(items: src.items)
        if !src.hasItems { _n.clearItems() }
        return _n
    }
}

extension StringsFrozenPackedGraph.Strings: CustomStringConvertible {
    public var description: String {
        var visited = Set<NodeKey>()
        return buildDescription(visited: &visited)
    }

    func buildDescription(visited: inout Set<NodeKey>) -> String {
        let __nodeKey = NodeKey(arena: _arenaId, typeId: Arena.stringsTypeId, index: __index)
        guard !visited.contains(__nodeKey) else { return "Strings@\(__index)" }
        visited.insert(__nodeKey)
        let itemsStr = String(describing: items)
        return "Strings@\(__index) { items: \(itemsStr) }"
    }
}

extension StringsFrozenPackedGraph.Strings: Hashable {
    public func hash(into hasher: inout Hasher) {
        var visited = Set<NodeKey>()
        hashInto(hasher: &hasher, visited: &visited)
    }

    func hashInto(hasher: inout Hasher, visited: inout Set<NodeKey>) {
        let __nodeKey = NodeKey(arena: _arenaId, typeId: Arena.stringsTypeId, index: __index)
        guard !visited.contains(__nodeKey) else { return }
        visited.insert(__nodeKey)
        hasher.combine(items)
    }
}

extension StringsFrozenPackedGraph.Strings: Equatable {
    public static func == (lhs: Self, rhs: Self) -> Bool {
        var visited = Set<ArenaPair>()
        return lhs.cycleAwareEquals(other: rhs, visited: &visited)
    }

    func cycleAwareEquals(other: Self, visited: inout Set<ArenaPair>) -> Bool {
        let pair = ArenaPair(
            leftArena: _arenaId, leftTypeId: Arena.stringsTypeId, leftIndex: __index,
            rightArena: other._arenaId, rightTypeId: Arena.stringsTypeId, rightIndex: other.__index
        )
        guard !visited.contains(pair) else { return true }
        visited.insert(pair)
        guard self.items == other.items else { return false }
        return true
    }
}

extension StringsFrozenPackedGraph.Strings {
    public static func == <OtherArena: StringsFrozenPackedGraph.StringsGraph>(lhs: Self, rhs: StringsFrozenPackedGraph.Strings<OtherArena>) -> Bool {
        var visited = Set<ArenaPair>()
        return lhs.cycleAwareEqualsAny(other: rhs, visited: &visited)
    }

    public static func != <OtherArena: StringsFrozenPackedGraph.StringsGraph>(lhs: Self, rhs: StringsFrozenPackedGraph.Strings<OtherArena>) -> Bool {
        return !(lhs == rhs)
    }

    func cycleAwareEqualsAny<OtherArena: StringsFrozenPackedGraph.StringsGraph>(
        other: StringsFrozenPackedGraph.Strings<OtherArena>,
        visited: inout Set<ArenaPair>
    ) -> Bool {
        let pair = ArenaPair(
            leftArena: _arenaId, leftTypeId: Arena.stringsTypeId, leftIndex: __index,
            rightArena: other._arenaId, rightTypeId: OtherArena.stringsTypeId, rightIndex: other.__index
        )
        guard !visited.contains(pair) else { return true }
        visited.insert(pair)
        guard self.items == other.items else { return false }
        return true
    }
}

extension StringsFrozenPackedGraph.Strings: ArenaNodeHandle {}
extension StringsFrozenPackedGraph.Strings: ArenaGraphStorable {
    var cycleIdentifier: ArenaCycleIdntifier {
        .init(nodeTypeId: Arena.stringsTypeId, nodeIndex: __index)
    }

    public func store(with builder: any ArenaBuilder) throws -> BufferOffset {
        if let offset = try builder.beginStoring(nodeId: cycleIdentifier) {
            return offset
        }
        _ = try storePacked(with: builder)
        let offset = builder.cursor
        try builder.finishStoring(nodeId: cycleIdentifier, offset: offset)
        return offset
    }

    public func storePacked(with builder: any ArenaBuilder) throws -> PackedStoreResult {
        let before = try builder.beginPackedStoring(nodeId: cycleIdentifier)
        if self.hasItems {
            _ = try self.items.storePacked(with: builder)
        }
        var _nilByte: UInt8 = 0
        if self.hasItems { _nilByte |= 1 }
        _ = try builder.store(number: _nilByte)
        _ = try builder.storeAsLEB(value: builder.cursor.value - before.value)
        return builder.finishPackedStoring(nodeId: cycleIdentifier)
    }
}

extension StringsFrozenPackedGraph.Arena {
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

    public static func restore(from data: Foundation.Data) throws -> StringsFrozenPackedGraph.Arena<Brand> {
        guard !data.isEmpty else { return StringsFrozenPackedGraph.Arena<Brand>() }
        let arena = StringsFrozenPackedGraph.Arena<Brand>()
        let (framing, lebLen) = try restoreLEB(from: data, at: 0)
        guard (framing & 1) == 0 else { throw ArenaRestoreError.missingHeader }
        guard ((framing >> 1) & 1) == 0 else { throw ArenaRestoreError.invalidFraming }
        let rootStart = lebLen + Int(framing >> 2)
        var cache = [Int: Int]()
        arena.root = try arena._restoreStrings(from: data, at: rootStart, cache: &cache)
        try arena._dagrDrain(cache: &cache)
        return arena
    }

    private func _restoreStrings(from data: Foundation.Data, at start: Int, cache: inout [Int: Int]) throws -> StringsFrozenPackedGraph.Strings<StringsFrozenPackedGraph.Arena<Brand>> {
        if let idx = cache[start] { return StringsFrozenPackedGraph.Strings(__packed: UInt64(idx), __graph: self) }
        try _dagrDepthEnter(); defer { _dagrDepth -= 1 }   // a node value: one level (spec/48)
        let idx = arenaOfStrings.count
        cache[start] = idx
        arenaOfStrings.append(StringsFrozenPackedGraph.StringsValues())
        var values = StringsFrozenPackedGraph.StringsValues()
        values._hasItems = false
        let (_, _blB) = try restoreLEB(from: data, at: start)
        var _cur = start + _blB
        let _obs0 = _cur + 0 < data.count ? data[_cur + 0] : UInt8(0)
        _cur += 1
        if _obs0 & 1 != 0 {
            let (_bbl_items, _bblB_items) = try restoreLEB(from: data, at: _cur)
            let _bend_items = _cur + _bblB_items + Int(_bbl_items)
            _cur += _bblB_items
            values._hasItems = true; values.items = try _restorePackedComplexArray(from: data, at: _cur, { try _dagrStrictUTF8($0) })
            _cur = _bend_items
        }
        arenaOfStrings[idx] = values
        return StringsFrozenPackedGraph.Strings(__packed: UInt64(idx), __graph: self)
    }

    private func _restoreStringsRef(from data: Foundation.Data, at start: Int, cache: inout [Int: Int]) throws -> StringsFrozenPackedGraph.Strings<StringsFrozenPackedGraph.Arena<Brand>> {
        let outer = _dagrDepth; _dagrDepth = 0; defer { _dagrDepth = outer }
        return try _restoreStrings(from: data, at: start, cache: &cache)
    }

}


// ── Direct Graph Builder ("spec/33-direct-graph-builder.md") ─────────────────────
// Arena-free construction for this packed-rooted tree: value structs in,
// byte-identical graph buffer out. `Direct.toData*(v) == Arena.toData*()`.
extension StringsFrozenPackedGraph {
    public enum Direct {
        public struct Strings: ArenaGraphStorable {
            public var items: [String]
            public var hasItems: Bool = true
            public init(items: [String] = []) {
                self.items = items
            }
            public func store(with builder: any ArenaBuilder) throws -> BufferOffset {
                _ = try storePacked(with: builder)
                return builder.cursor
            }
            public func storePacked(with builder: any ArenaBuilder) throws -> PackedStoreResult {
                let before = builder.cursor
        if self.hasItems {
            _ = try self.items.storePacked(with: builder)
        }
        var _nilByte: UInt8 = 0
        if self.hasItems { _nilByte |= 1 }
        _ = try builder.store(number: _nilByte)
                _ = try builder.storeAsLEB(value: builder.cursor.value - before.value)
                return .raw(0)
            }
        }

        /// `alignmentOffset`: the bytes that will precede this buffer in its envelope (spec 12 §14).
        public static func toData(_ root: Strings, alignmentOffset: Int = 0) throws -> Foundation.Data {
            let builder = DataArenaBuilder()
            builder.alignmentOffset = alignmentOffset
            let rootOffset = try root.store(with: builder)
            _ = try builder.storeAsLEB(value: (builder.cursor.value - rootOffset.value) << 2)
            return builder.makeData
        }
    }
}
