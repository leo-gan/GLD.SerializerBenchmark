import Foundation

extension TelemetryGraph {

    public struct TelemetryAccessor {
        private let _data: Foundation.Data
        internal let _nodeStart: Int
        private var _r0: Range<Int>? = nil  // source
        private var _v1: Int64? = nil  // ts
        private var _r2: Range<Int>? = nil  // tags
        private var _r3: Range<Int>? = nil  // values

        public init(data: Foundation.Data, at start: Int) throws {
            _data = data
            _nodeStart = start
            let (_bl, _blB) = try restoreLEB(from: data, at: start)
            var _cursor = start + _blB
            let _end = _cursor + _dagrPos(_bl)

            if _cursor < _end {
                let (_tag0, _tag0B) = try restoreLEB(from: data, at: _cursor)
                if _dagrPos(_tag0) >> 1 == 0 {
                    _cursor += _tag0B
                    let (_sv0, _sb0) = try restoreLEB(from: data, at: _cursor)
                    _cursor += _sb0
                    _r0 = _cursor ..< (_cursor + _dagrPos(_sv0))
                    _cursor += _dagrPos(_sv0)
                }
            }
            if _cursor < _end {
                let (_tag1, _tag1B) = try restoreLEB(from: data, at: _cursor)
                if _dagrPos(_tag1) >> 1 == 1 {
                    _cursor += _tag1B
                    if _tag1 & 1 == 0 {
                        let (_v, _vB) = try restoreLEB(from: data, at: _cursor)
                        _v1 = Int64(truncatingIfNeeded: _v.fromZigZag); _cursor += _vB
                    } else {
                        _v1 = try Int64.restore(from: data, at: _cursor); _cursor += 8
                    }
                }
            }
            if _cursor < _end {
                let (_tag2, _tag2B) = try restoreLEB(from: data, at: _cursor)
                if _dagrPos(_tag2) >> 1 == 2 {
                    _cursor += _tag2B
                    let (_abl2, _ablB2) = try restoreLEB(from: data, at: _cursor)
                    _r2 = (_cursor + _ablB2) ..< (_cursor + _ablB2 + _dagrPos(_abl2))
                    _cursor += _ablB2 + _dagrPos(_abl2)
                }
            }
            if _cursor < _end {
                let (_tag3, _tag3B) = try restoreLEB(from: data, at: _cursor)
                if _dagrPos(_tag3) >> 1 == 3 {
                    _cursor += _tag3B
                    let (_abl3, _ablB3) = try restoreLEB(from: data, at: _cursor)
                    _r3 = (_cursor + _ablB3) ..< (_cursor + _ablB3 + _dagrPos(_abl3))
                    _cursor += _ablB3 + _dagrPos(_abl3)
                }
            }
        }

        public var source: String? {
            guard let r = _r0 else { return nil }
            return _dagrUTF8(_dagrSlice(_data, r))
        }

        public var ts: Int64? { return _v1 }

        public var tags: PackedUtf8ArrayAccessor {
            if let __r = _r2 { return PackedUtf8ArrayAccessor(_data, at: __r.lowerBound) }
            return PackedUtf8ArrayAccessor(_data, at: -1)
        }

        public var values: PackedF64ArrayAccessor {
            if let __r = _r3 { return PackedF64ArrayAccessor(_data, at: __r.lowerBound) }
            return PackedF64ArrayAccessor(_data, at: -1)
        }

    }

    public static func lazyRoot(from data: Foundation.Data) throws -> TelemetryAccessor {
        try lazyRoot(from: data, at: 0)
    }
    public static func lazyRoot(from data: Foundation.Data, at start: Int) throws -> TelemetryAccessor {
        let (framing, hdrBytes) = try restoreLEB(from: data, at: start)
        guard (framing & 1) == 0 else { throw ArenaRestoreError.missingHeader }
        return try TelemetryAccessor(data: data, at: start + hdrBytes + _dagrPos(framing >> 2))
    }


}
