export default function parseMeshData(buffer) {
  if(buffer.length < 26) {
    throw new Error("Buffer too short to parse header")
  }
  const headerBuf = buffer.subarray(0, 26)
  const Length = headerBuf.readUInt8(0)
  const PacketType = headerBuf.readUInt8(1)
  const DestAddr = getHexString(buffer, 2, 8)
  const SourceAddr = getHexString(buffer, 10, 8)
  const FinalSource = getHexString(buffer, 18, 2)
  const FinalDest = getHexString(buffer, 20, 2)
  const Challenge = headerBuf.readUInt32LE(22)
  return {
    header: {
      Length,
      PacketType,
      DestAddr,
      SourceAddr,
      FinalSource,
      FinalDest,
      Challenge
    }
  }

}

function getHexString(buffer, start, length) {
  return buffer.subarray(start, start + length).toString('hex')
}
