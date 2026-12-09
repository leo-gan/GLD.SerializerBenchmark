import Foundation

public enum StringsRegularGraph {
    public struct StringsValues {
        public var items: [String] = []
        public var _hasItems: Bool = true
    }

    public protocol StringsArena: AnyObject {
        static var stringsTypeId: Int { get }
        var arenaOfStrings: [StringsValues] { get set }
    }

    public typealias StringsRegularGraphGraph = StringsArena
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
    //   let arena = StringsRegularGraph.Arena<MyBrand>()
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

extension StringsRegularGraph.Arena {
    public func newStrings(items: [String] = []) -> StringsRegularGraph.Strings<StringsRegularGraph.Arena<Brand>> {
        let _idx: Int
        _idx = arenaOfStrings.count
        arenaOfStrings.append(StringsRegularGraph.StringsValues(items: items))
        let _packed = UInt64(_idx)
        return StringsRegularGraph.Strings(__packed: _packed, __graph: self)
    }
}

extension StringsRegularGraph.Arena {
    public func adopt<S: StringsRegularGraph.StringsGraph>(_ src: StringsRegularGraph.Strings<S>) throws -> StringsRegularGraph.Strings<StringsRegularGraph.Arena<Brand>> {
        var _seen = Set<UInt64>()
        return try _adopt(src, &_seen)
    }
    func _adopt<S: StringsRegularGraph.StringsGraph>(_ src: StringsRegularGraph.Strings<S>, _ _seen: inout Set<UInt64>) throws -> StringsRegularGraph.Strings<StringsRegularGraph.Arena<Brand>> {
        guard _seen.insert((UInt64(0) << 48) | UInt64(src._index)).inserted else { throw DagrError.cyclicAdopt }
        defer { _seen.remove((UInt64(0) << 48) | UInt64(src._index)) }
        let _n = newStrings(items: src.items)
        if !src.hasItems { _n.clearItems() }
        return _n
    }
}

extension StringsRegularGraph.Strings: CustomStringConvertible {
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

extension StringsRegularGraph.Strings: Hashable {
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

extension StringsRegularGraph.Strings: Equatable {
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

extension StringsRegularGraph.Strings {
    public static func == <OtherArena: StringsRegularGraph.StringsGraph>(lhs: Self, rhs: StringsRegularGraph.Strings<OtherArena>) -> Bool {
        var visited = Set<ArenaPair>()
        return lhs.cycleAwareEqualsAny(other: rhs, visited: &visited)
    }

    public static func != <OtherArena: StringsRegularGraph.StringsGraph>(lhs: Self, rhs: StringsRegularGraph.Strings<OtherArena>) -> Bool {
        return !(lhs == rhs)
    }

    func cycleAwareEqualsAny<OtherArena: StringsRegularGraph.StringsGraph>(
        other: StringsRegularGraph.Strings<OtherArena>,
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

extension StringsRegularGraph.Strings: ArenaNodeHandle {}
extension StringsRegularGraph.Strings: ArenaGraphStorable {
    var cycleIdentifier: ArenaCycleIdntifier {
        .init(nodeTypeId: Arena.stringsTypeId, nodeIndex: __index)
    }

    public func store(with builder: any ArenaBuilder) throws -> BufferOffset {
        if let offset = try builder.beginStoring(nodeId: cycleIdentifier) {
            return offset
        }
        let _itemsValueOffset: BufferOffset? = try !self.hasItems ? nil : self.items.store(with: builder)
        let _itemsOffset: BufferOffset? = try _itemsValueOffset?.storeForwardPointer(with: builder)
        let offset = try builder.store(vTable: [_itemsOffset])
        try builder.finishStoring(nodeId: cycleIdentifier, offset: offset)
        return offset
    }

    public func storePacked(with builder: any ArenaBuilder) throws -> PackedStoreResult {
        let before = try builder.beginPackedStoring(nodeId: cycleIdentifier)
        if self.hasItems {
            _ = try self.items.storePacked(with: builder).store(index: 0, with: builder)
        }
        _ = try builder.storeAsLEB(value: builder.cursor.value - before.value)
        return builder.finishPackedStoring(nodeId: cycleIdentifier)
    }
}

extension StringsRegularGraph.Arena {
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

    public static func restore(from data: Foundation.Data) throws -> StringsRegularGraph.Arena<Brand> {
        guard !data.isEmpty else { return StringsRegularGraph.Arena<Brand>() }
        let arena = StringsRegularGraph.Arena<Brand>()
        let (framing, lebLen) = try restoreLEB(from: data, at: 0)
        guard (framing & 1) == 0 else { throw ArenaRestoreError.missingHeader }
        guard ((framing >> 1) & 1) == 0 else { throw ArenaRestoreError.invalidFraming }
        let rootStart = lebLen + Int(framing >> 2)
        var cache = [Int: Int]()
        arena.root = try arena._restoreStrings(from: data, at: rootStart, cache: &cache)
        try arena._dagrDrain(cache: &cache)
        return arena
    }

    private func _restoreStrings(from data: Foundation.Data, at start: Int, cache: inout [Int: Int]) throws -> StringsRegularGraph.Strings<StringsRegularGraph.Arena<Brand>> {
        if let idx = cache[start] { return StringsRegularGraph.Strings(__packed: UInt64(idx), __graph: self) }
        let idx = arenaOfStrings.count
        cache[start] = idx
        arenaOfStrings.append(StringsRegularGraph.StringsValues())
        _dagrPending.append { [unowned self] cache in try self._fillStrings(from: data, at: start, idx: idx, cache: &cache) }
        return StringsRegularGraph.Strings(__packed: UInt64(idx), __graph: self)
    }

    private func _fillStrings(from data: Foundation.Data, at start: Int, idx: Int, cache: inout [Int: Int]) throws {
        try _dagrDepthEnter(); defer { _dagrDepth -= 1 }   // a node value: one level (spec/48)
        var values = StringsRegularGraph.StringsValues()
        values._hasItems = false
        let vtable = try restoreRTypeVTable(from: data, start: start)
        if 0 < vtable.count, let _off0 = vtable[0] {
            let (_fwd0, _fwdb0) = try readV62(from: data, at: start + Int(_off0))
            values._hasItems = true; values.items = try _restorePrimArray(type: String.self, from: data, at: start + Int(_off0) + _fwdb0 + Int(_fwd0))
        }
        arenaOfStrings[idx] = values
    }

    private func _restoreStringsPacked(from data: Foundation.Data, at start: Int, cache: inout [Int: Int]) throws -> StringsRegularGraph.Strings<StringsRegularGraph.Arena<Brand>> {
        if let idx = cache[start] { return StringsRegularGraph.Strings(__packed: UInt64(idx), __graph: self) }
        try _dagrDepthEnter(); defer { _dagrDepth -= 1 }   // a node value: one level (spec/48)
        let idx = arenaOfStrings.count
        cache[start] = idx
        arenaOfStrings.append(StringsRegularGraph.StringsValues())
        var values = StringsRegularGraph.StringsValues()
        values._hasItems = false
        let (_bl, _blB) = try restoreLEB(from: data, at: start)
        var _cursor = start + _blB
        let _end = _cursor + Int(_bl)
        if _cursor < _end {
            let (_tag, _tagB) = try restoreLEB(from: data, at: _cursor)
            if Int(_tag) >> 1 == 0 {
                _cursor += _tagB
                let (_abl_items, _ablB_items) = try restoreLEB(from: data, at: _cursor)
                let _s_items = _cursor + _ablB_items
                let (_cnt_items, _cntB_items) = try restoreLEB(from: data, at: _s_items)
                var _arr_items = [String]()
                var _pos_items = _s_items + _cntB_items
                for _ in 0..<Int(_cnt_items) {
                    let (_sv, _sb) = try restoreLEB(from: data, at: _pos_items); _pos_items += _sb
                    _arr_items.append(try _dagrStrictUTF8(data[_pos_items..<(_pos_items + Int(_sv))]))
                    _pos_items += Int(_sv)
                }
                values._hasItems = true; values.items = _arr_items
                _cursor = _s_items + Int(_abl_items)
            }
        }
        arenaOfStrings[idx] = values
        return StringsRegularGraph.Strings(__packed: UInt64(idx), __graph: self)
    }

}
