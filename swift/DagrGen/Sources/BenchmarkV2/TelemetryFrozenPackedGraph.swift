import Foundation

public enum TelemetryFrozenPackedGraph {
    public struct TelemetryValues {
        public var source: String? = nil
        public var ts: Int64? = nil
        public var tags: [String] = []
        public var _hasTags: Bool = true
        public var values: [Double] = []
        public var _hasValues: Bool = true
    }

    public protocol TelemetryArena: AnyObject {
        static var telemetryTypeId: Int { get }
        var arenaOfTelemetry: [TelemetryValues] { get set }
    }

    public typealias TelemetryFrozenPackedGraphGraph = TelemetryArena
    public typealias TelemetryGraph = TelemetryArena

    public struct Telemetry<Arena: TelemetryGraph> {
        let __packed: UInt64
        unowned let __graph: Arena

        var __index: Int { Int(__packed & 0x0000_00FF_FFFF_FFFF) }
        var _generation: UInt32 { UInt32(__packed >> 40) }
        var _index: Int { __index }
        var _arenaId: ObjectIdentifier { ObjectIdentifier(__graph) }

        public var source: String? {
            get { __graph.arenaOfTelemetry[__index].source }
            nonmutating set { __graph.arenaOfTelemetry[__index].source = newValue }
        }
        public var ts: Int64? {
            get { __graph.arenaOfTelemetry[__index].ts }
            nonmutating set { __graph.arenaOfTelemetry[__index].ts = newValue }
        }
        public var tags: [String] {
            get { __graph.arenaOfTelemetry[__index].tags }
            nonmutating set { __graph.arenaOfTelemetry[__index]._hasTags = true; __graph.arenaOfTelemetry[__index].tags = newValue }
        }
        public var values: [Double] {
            get { __graph.arenaOfTelemetry[__index].values }
            nonmutating set { __graph.arenaOfTelemetry[__index]._hasValues = true; __graph.arenaOfTelemetry[__index].values = newValue }
        }
        /// Whether `tags` is present. An absent array reads as `[]`, like an empty one.
        public var hasTags: Bool { __graph.arenaOfTelemetry[__index]._hasTags || !__graph.arenaOfTelemetry[__index].tags.isEmpty }
        /// Makes `tags` absent (assigning an array, an empty one included, makes it present).
        public func clearTags() { __graph.arenaOfTelemetry[__index].tags = []; __graph.arenaOfTelemetry[__index]._hasTags = false }
        /// Whether `values` is present. An absent array reads as `[]`, like an empty one.
        public var hasValues: Bool { __graph.arenaOfTelemetry[__index]._hasValues || !__graph.arenaOfTelemetry[__index].values.isEmpty }
        /// Makes `values` absent (assigning an array, an empty one included, makes it present).
        public func clearValues() { __graph.arenaOfTelemetry[__index].values = []; __graph.arenaOfTelemetry[__index]._hasValues = false }
    }

    // ── Arena<Brand> ─────────────────────────────────────────────────────────────────
    //
    // Brand is a phantom type — declare an empty enum per arena scope:
    //
    //   enum MyBrand {}
    //   let arena = TelemetryFrozenPackedGraph.Arena<MyBrand>()
    //
    public class Arena<Brand>: TelemetryArena {
        public static var telemetryTypeId: Int { 0 }
        public var arenaOfTelemetry: [TelemetryValues] = []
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
        public var root: Telemetry<Arena<Brand>>? {
            get { _root.map { Telemetry(__packed: $0, __graph: self) } }
            set { _root = newValue?.__packed }
        }
    }


}

extension TelemetryFrozenPackedGraph.Arena {
    public func newTelemetry(source: String? = nil, ts: Int64? = nil, tags: [String] = [], values: [Double] = []) -> TelemetryFrozenPackedGraph.Telemetry<TelemetryFrozenPackedGraph.Arena<Brand>> {
        let _idx: Int
        _idx = arenaOfTelemetry.count
        arenaOfTelemetry.append(TelemetryFrozenPackedGraph.TelemetryValues(source: source, ts: ts, tags: tags, values: values))
        let _packed = UInt64(_idx)
        return TelemetryFrozenPackedGraph.Telemetry(__packed: _packed, __graph: self)
    }
}

extension TelemetryFrozenPackedGraph.Arena {
    public func adopt<S: TelemetryFrozenPackedGraph.TelemetryGraph>(_ src: TelemetryFrozenPackedGraph.Telemetry<S>) throws -> TelemetryFrozenPackedGraph.Telemetry<TelemetryFrozenPackedGraph.Arena<Brand>> {
        var _seen = Set<UInt64>()
        return try _adopt(src, &_seen)
    }
    func _adopt<S: TelemetryFrozenPackedGraph.TelemetryGraph>(_ src: TelemetryFrozenPackedGraph.Telemetry<S>, _ _seen: inout Set<UInt64>) throws -> TelemetryFrozenPackedGraph.Telemetry<TelemetryFrozenPackedGraph.Arena<Brand>> {
        guard _seen.insert((UInt64(0) << 48) | UInt64(src._index)).inserted else { throw DagrError.cyclicAdopt }
        defer { _seen.remove((UInt64(0) << 48) | UInt64(src._index)) }
        let _n = newTelemetry(source: src.source, ts: src.ts, tags: src.tags, values: src.values)
        if !src.hasTags { _n.clearTags() }
        if !src.hasValues { _n.clearValues() }
        return _n
    }
}

extension TelemetryFrozenPackedGraph.Telemetry: CustomStringConvertible {
    public var description: String {
        var visited = Set<NodeKey>()
        return buildDescription(visited: &visited)
    }

    func buildDescription(visited: inout Set<NodeKey>) -> String {
        let __nodeKey = NodeKey(arena: _arenaId, typeId: Arena.telemetryTypeId, index: __index)
        guard !visited.contains(__nodeKey) else { return "Telemetry@\(__index)" }
        visited.insert(__nodeKey)
        let sourceStr = source.map { "\"\($0)\"" } ?? "nil"
        let tsStr = String(describing: ts)
        let tagsStr = String(describing: tags)
        let valuesStr = String(describing: values)
        return "Telemetry@\(__index) { source: \(sourceStr), ts: \(tsStr), tags: \(tagsStr), values: \(valuesStr) }"
    }
}

extension TelemetryFrozenPackedGraph.Telemetry: Hashable {
    public func hash(into hasher: inout Hasher) {
        var visited = Set<NodeKey>()
        hashInto(hasher: &hasher, visited: &visited)
    }

    func hashInto(hasher: inout Hasher, visited: inout Set<NodeKey>) {
        let __nodeKey = NodeKey(arena: _arenaId, typeId: Arena.telemetryTypeId, index: __index)
        guard !visited.contains(__nodeKey) else { return }
        visited.insert(__nodeKey)
        hasher.combine(source)
        hasher.combine(ts)
        hasher.combine(tags)
        hasher.combine(values)
    }
}

extension TelemetryFrozenPackedGraph.Telemetry: Equatable {
    public static func == (lhs: Self, rhs: Self) -> Bool {
        var visited = Set<ArenaPair>()
        return lhs.cycleAwareEquals(other: rhs, visited: &visited)
    }

    func cycleAwareEquals(other: Self, visited: inout Set<ArenaPair>) -> Bool {
        let pair = ArenaPair(
            leftArena: _arenaId, leftTypeId: Arena.telemetryTypeId, leftIndex: __index,
            rightArena: other._arenaId, rightTypeId: Arena.telemetryTypeId, rightIndex: other.__index
        )
        guard !visited.contains(pair) else { return true }
        visited.insert(pair)
        guard self.source == other.source else { return false }
        guard self.ts == other.ts else { return false }
        guard self.tags == other.tags else { return false }
        guard self.values == other.values else { return false }
        return true
    }
}

extension TelemetryFrozenPackedGraph.Telemetry {
    public static func == <OtherArena: TelemetryFrozenPackedGraph.TelemetryGraph>(lhs: Self, rhs: TelemetryFrozenPackedGraph.Telemetry<OtherArena>) -> Bool {
        var visited = Set<ArenaPair>()
        return lhs.cycleAwareEqualsAny(other: rhs, visited: &visited)
    }

    public static func != <OtherArena: TelemetryFrozenPackedGraph.TelemetryGraph>(lhs: Self, rhs: TelemetryFrozenPackedGraph.Telemetry<OtherArena>) -> Bool {
        return !(lhs == rhs)
    }

    func cycleAwareEqualsAny<OtherArena: TelemetryFrozenPackedGraph.TelemetryGraph>(
        other: TelemetryFrozenPackedGraph.Telemetry<OtherArena>,
        visited: inout Set<ArenaPair>
    ) -> Bool {
        let pair = ArenaPair(
            leftArena: _arenaId, leftTypeId: Arena.telemetryTypeId, leftIndex: __index,
            rightArena: other._arenaId, rightTypeId: OtherArena.telemetryTypeId, rightIndex: other.__index
        )
        guard !visited.contains(pair) else { return true }
        visited.insert(pair)
        guard self.source == other.source else { return false }
        guard self.ts == other.ts else { return false }
        guard self.tags == other.tags else { return false }
        guard self.values == other.values else { return false }
        return true
    }
}

extension TelemetryFrozenPackedGraph.Telemetry: ArenaNodeHandle {}
extension TelemetryFrozenPackedGraph.Telemetry: ArenaGraphStorable {
    var cycleIdentifier: ArenaCycleIdntifier {
        .init(nodeTypeId: Arena.telemetryTypeId, nodeIndex: __index)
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
        if self.hasValues {
            do {
                let _bef_values = builder.cursor
                try _dagrStoreRawArray(self.values, with: builder)
                _ = try builder.storeAsLEB(value: (UInt64(self.values.count) << 2) | 1)
                _ = try builder.storeAsLEB(value: builder.cursor.value - _bef_values.value)
            }
        }
        if self.hasTags {
            _ = try self.tags.storePacked(with: builder)
        }
        let _tsPackedResult = try self.ts?.storePacked(with: builder)
        _ = try self.source?.storePacked(with: builder)
        var _encByte: UInt8 = 0
        if _tsPackedResult?.isRaw ?? false { _encByte |= 1 }
        _ = try builder.store(number: _encByte)
        var _nilByte: UInt8 = 0
        if self.source != nil { _nilByte |= 1 }
        if self.ts != nil { _nilByte |= 2 }
        if self.hasTags { _nilByte |= 4 }
        if self.hasValues { _nilByte |= 8 }
        _ = try builder.store(number: _nilByte)
        _ = try builder.storeAsLEB(value: builder.cursor.value - before.value)
        return builder.finishPackedStoring(nodeId: cycleIdentifier)
    }
}

extension TelemetryFrozenPackedGraph.Arena {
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

    public static func restore(from data: Foundation.Data) throws -> TelemetryFrozenPackedGraph.Arena<Brand> {
        guard !data.isEmpty else { return TelemetryFrozenPackedGraph.Arena<Brand>() }
        let arena = TelemetryFrozenPackedGraph.Arena<Brand>()
        let (framing, lebLen) = try restoreLEB(from: data, at: 0)
        guard (framing & 1) == 0 else { throw ArenaRestoreError.missingHeader }
        guard ((framing >> 1) & 1) == 0 else { throw ArenaRestoreError.invalidFraming }
        let rootStart = lebLen + Int(framing >> 2)
        var cache = [Int: Int]()
        arena.root = try arena._restoreTelemetry(from: data, at: rootStart, cache: &cache)
        try arena._dagrDrain(cache: &cache)
        return arena
    }

    private func _restoreTelemetry(from data: Foundation.Data, at start: Int, cache: inout [Int: Int]) throws -> TelemetryFrozenPackedGraph.Telemetry<TelemetryFrozenPackedGraph.Arena<Brand>> {
        if let idx = cache[start] { return TelemetryFrozenPackedGraph.Telemetry(__packed: UInt64(idx), __graph: self) }
        try _dagrDepthEnter(); defer { _dagrDepth -= 1 }   // a node value: one level (spec/48)
        let idx = arenaOfTelemetry.count
        cache[start] = idx
        arenaOfTelemetry.append(TelemetryFrozenPackedGraph.TelemetryValues())
        var values = TelemetryFrozenPackedGraph.TelemetryValues()
        values._hasTags = false; values._hasValues = false
        let (_, _blB) = try restoreLEB(from: data, at: start)
        var _cur = start + _blB
        let _obs0 = _cur + 0 < data.count ? data[_cur + 0] : UInt8(0)
        _cur += 1
        let _ebs0 = _cur + 0 < data.count ? data[_cur + 0] : UInt8(0)
        _cur += 1
        if _obs0 & 1 != 0 {
            let (_sv_source, _sb_source) = try restoreLEB(from: data, at: _cur); _cur += _sb_source
            values.source = try _dagrStrictUTF8(data[_cur..<(_cur + Int(_sv_source))])
            _cur += Int(_sv_source)
        }
        if _obs0 & 2 != 0 {
            if _ebs0 & 1 != 0 {
                values.ts = try Int64.restore(from: data, at: _cur); _cur += 8
            } else {
                let (_lv_ts, _lb_ts) = try restoreLEB(from: data, at: _cur)
                values.ts = Int64(_lv_ts.fromZigZag); _cur += _lb_ts
            }
        }
        if _obs0 & 4 != 0 {
            let (_bbl_tags, _bblB_tags) = try restoreLEB(from: data, at: _cur)
            let _bend_tags = _cur + _bblB_tags + Int(_bbl_tags)
            _cur += _bblB_tags
            values._hasTags = true; values.tags = try _restorePackedComplexArray(from: data, at: _cur, { try _dagrStrictUTF8($0) })
            _cur = _bend_tags
        }
        if _obs0 & 8 != 0 {
            let (_bbl_values, _bblB_values) = try restoreLEB(from: data, at: _cur)
            let _bend_values = _cur + _bblB_values + Int(_bbl_values)
            _cur += _bblB_values
            let (_fhdr_values, _) = try restoreLEB(from: data, at: _cur)
            if _fhdr_values & 3 == 1 {
                values._hasValues = true; values.values = try _restorePackedFloatArray(from: data, at: _cur) { (Double(bitPattern: _readRawLE(from: $0, at: $1, width: 8) ?? 0), 8) }
            } else {
                values._hasValues = true; values.values = try _restorePackedFloatArray(from: data, at: _cur) { try _decodePackedFloat64(from: $0, at: $1) }
            }
            _cur = _bend_values
        }
        arenaOfTelemetry[idx] = values
        return TelemetryFrozenPackedGraph.Telemetry(__packed: UInt64(idx), __graph: self)
    }

    private func _restoreTelemetryRef(from data: Foundation.Data, at start: Int, cache: inout [Int: Int]) throws -> TelemetryFrozenPackedGraph.Telemetry<TelemetryFrozenPackedGraph.Arena<Brand>> {
        let outer = _dagrDepth; _dagrDepth = 0; defer { _dagrDepth = outer }
        return try _restoreTelemetry(from: data, at: start, cache: &cache)
    }

}


// ── Direct Graph Builder ("spec/33-direct-graph-builder.md") ─────────────────────
// Arena-free construction for this packed-rooted tree: value structs in,
// byte-identical graph buffer out. `Direct.toData*(v) == Arena.toData*()`.
extension TelemetryFrozenPackedGraph {
    public enum Direct {
        public struct Telemetry: ArenaGraphStorable {
            public var source: String?
            public var ts: Int64?
            public var tags: [String]
            public var hasTags: Bool = true
            public var values: [Double]
            public var hasValues: Bool = true
            public init(source: String? = nil, ts: Int64? = nil, tags: [String] = [], values: [Double] = []) {
                self.source = source
                self.ts = ts
                self.tags = tags
                self.values = values
            }
            public func store(with builder: any ArenaBuilder) throws -> BufferOffset {
                _ = try storePacked(with: builder)
                return builder.cursor
            }
            public func storePacked(with builder: any ArenaBuilder) throws -> PackedStoreResult {
                let before = builder.cursor
        if self.hasValues {
            do {
                let _bef_values = builder.cursor
                try _dagrStoreRawArray(self.values, with: builder)
                _ = try builder.storeAsLEB(value: (UInt64(self.values.count) << 2) | 1)
                _ = try builder.storeAsLEB(value: builder.cursor.value - _bef_values.value)
            }
        }
        if self.hasTags {
            _ = try self.tags.storePacked(with: builder)
        }
        let _tsPackedResult = try self.ts?.storePacked(with: builder)
        _ = try self.source?.storePacked(with: builder)
        var _encByte: UInt8 = 0
        if _tsPackedResult?.isRaw ?? false { _encByte |= 1 }
        _ = try builder.store(number: _encByte)
        var _nilByte: UInt8 = 0
        if self.source != nil { _nilByte |= 1 }
        if self.ts != nil { _nilByte |= 2 }
        if self.hasTags { _nilByte |= 4 }
        if self.hasValues { _nilByte |= 8 }
        _ = try builder.store(number: _nilByte)
                _ = try builder.storeAsLEB(value: builder.cursor.value - before.value)
                return .raw(0)
            }
        }

        /// `alignmentOffset`: the bytes that will precede this buffer in its envelope (spec 12 §14).
        public static func toData(_ root: Telemetry, alignmentOffset: Int = 0) throws -> Foundation.Data {
            let builder = DataArenaBuilder()
            builder.alignmentOffset = alignmentOffset
            let rootOffset = try root.store(with: builder)
            _ = try builder.storeAsLEB(value: (builder.cursor.value - rootOffset.value) << 2)
            return builder.makeData
        }
    }
}
