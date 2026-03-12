import { Transform } from 'stream'

/**
 * Packet format:
 *   AA 55 LEN ID DATA[LEN] 0D 0A
 *   AA 55 04 01 1A 2B 3C 4D 0D 0A
 *
 * Where:
 *   AA 55  — magic header (2 bytes)
 *   LEN    — length of DATA field (1 byte, unsigned)
 *   ID     — packet identifier (1 byte)
 *   DATA   — payload (LEN bytes)
 *   0D 0A  — tail / end-of-packet marker (2 bytes)
 *
 * Total packet size: 2 + 1 + 1 + LEN + 2 = LEN + 6 bytes
 *
 * Usage (identical to serialport parsers):
 *
 *   import { PacketParser } from './parser.js'
 *
 *   const parser = port.pipe(new PacketParser())
 *   parser.on('data', (packet) => {
 *     console.log('id :', packet.id)
 *     console.log('data:', packet.data)
 *     console.log('raw :', packet.raw)
 *   })
 *
 * The 'data' event is emitted with an object:
 *   {
 *     id:   <number>,  // packet ID byte
 *     data: <Buffer>,  // payload bytes
 *     raw:  <Buffer>,  // full raw packet including header and tail
 *   }
 */

const HEADER_0 = 0xaa
const HEADER_1 = 0x55
const TAIL_0   = 0x0d
const TAIL_1   = 0x0a

// Parser states
const STATE_WAIT_HEADER_0 = 0
const STATE_WAIT_HEADER_1 = 1
const STATE_READ_LEN      = 2
const STATE_READ_ID       = 3
const STATE_READ_DATA     = 4
const STATE_WAIT_TAIL_0   = 5
const STATE_WAIT_TAIL_1   = 6

export class D2Parser extends Transform {
  /** @type {number} */
  _state = STATE_WAIT_HEADER_0

  /** @type {number} */
  _dataLen = 0

  /** @type {number} */
  _packetId = 0

  /** @type {Buffer[]} */
  _chunks = []

  /** @type {number} */
  _bytesRead = 0

  constructor(options = {}) {
    // objectMode: true so that downstream 'data' events carry parsed objects
    super({ ...options, readableObjectMode: true })
  }

  _transform(chunk, _encoding, callback) {
    for (let i = 0; i < chunk.length; i++) {
      this._processByte(chunk[i])
    }
    callback()
  }

  _flush(callback) {
    // Discard any incomplete packet on stream end
    this._reset()
    callback()
  }

  /**
   * Process a single byte through the state machine.
   * @param {number} byte
   */
  _processByte(byte) {
    switch (this._state) {

      case STATE_WAIT_HEADER_0:
        if (byte === HEADER_0) {
          this._reset()
          this._appendByte(byte)
          this._state = STATE_WAIT_HEADER_1
        }
        break

      case STATE_WAIT_HEADER_1:
        if (byte === HEADER_1) {
          this._appendByte(byte)
          this._state = STATE_READ_LEN
        } else {
          // False start — back to beginning
          this._reset()
          // Re-check this byte as a potential new header start
          if (byte === HEADER_0) {
            this._appendByte(byte)
            this._state = STATE_WAIT_HEADER_1
          }
        }
        break

      case STATE_READ_LEN:
        this._dataLen = byte
        this._appendByte(byte)
        this._state = STATE_READ_ID
        break

      case STATE_READ_ID:
        this._packetId = byte
        this._appendByte(byte)
        // If no data bytes — go straight to tail
        this._state = this._dataLen > 0 ? STATE_READ_DATA : STATE_WAIT_TAIL_0
        break

      case STATE_READ_DATA:
        this._appendByte(byte)
        if (this._bytesRead >= 4 + this._dataLen) {
          // 4 = AA + 55 + LEN + ID, all data bytes collected
          this._state = STATE_WAIT_TAIL_0
        }
        break

      case STATE_WAIT_TAIL_0:
        if (byte === TAIL_0) {
          this._appendByte(byte)
          this._state = STATE_WAIT_TAIL_1
        } else {
          // Corrupt packet — discard and resync
          this._reset()
          if (byte === HEADER_0) {
            this._appendByte(byte)
            this._state = STATE_WAIT_HEADER_1
          }
        }
        break

      case STATE_WAIT_TAIL_1:
        if (byte === TAIL_1) {
          this._appendByte(byte)
          this._emitPacket()
        } else {
          // Corrupt packet — discard and resync
          this._reset()
          if (byte === HEADER_0) {
            this._appendByte(byte)
            this._state = STATE_WAIT_HEADER_1
          }
        }
        break

      default:
        this._reset()
    }
  }

  /**
   * Append a single byte to the accumulation buffer.
   * @param {number} byte
   */
  _appendByte(byte) {
    this._chunks.push(Buffer.from([byte]))
    this._bytesRead++
  }

  /**
   * Emit a successfully parsed packet and reset state.
   */
  _emitPacket() {
    const raw  = Buffer.concat(this._chunks)
    const id   = raw[3]
    const data = raw.slice(4, 4 + this._dataLen)

    this.push({ id, data, raw })
    this._reset()
  }

  /**
   * Reset internal state machine to initial state.
   */
  _reset() {
    this._state     = STATE_WAIT_HEADER_0
    this._dataLen   = 0
    this._packetId  = 0
    this._chunks    = []
    this._bytesRead = 0
  }
}

