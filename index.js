import {Listener} from "./listener.js"
import {Sender} from "./sender.js";
import {Storage} from "./storage.js";
import os from 'os';
import parseMeshData from "./meshParser.js";

const hostname = os.hostname();
const comPath = process.argv[2] || 'COM10';
const baudRate = parseInt(process.argv[3], 10) || 115200;

const storage = new Storage('log.db');
const listener = new Listener({baudRate, path: comPath});

const sender = new Sender({
  tag: hostname,
  socket: {
    host: 'localhost',
    port: 24224
  },
  // timeout: 1000,
  // reconnectInterval: 600_000, // 10 minutes
  sendQueueMaxLimit: {
    // size: 1024 * 1024, // 1MB
    count: 10
  },
  milliseconds: true,
  ack: {
    ackTimeout: 50
  },
  // eventRetry: {
  //   attempts: 1,
  //   onError: err => console.error('Failed to send message after retries:')
  // },
  onSocketError: (err) => {
    console.error("error!", err)
  }
})

listener.open().catch((err) => {
  console.error('Failed to open serial port:', err);
  process.exit(1);
});


listener.on('data', async (message) => {
  const {data, raw, id} = message
  const parsedMessage = parseMeshData(data)
  storage.saveMessage({...parsedMessage, transferId: id, raw})
  sender.message({data: data.toString('hex')});
})

listener.on('open', async () => {
  sender.system('Serial port opened');
})

listener.on('error', async (error) => {
  sender.error(`Serial port error: ${error.message}`);
})
