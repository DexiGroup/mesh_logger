import {hrtime} from 'node:process'
import {FluentClient, EventTime} from '@fluent-org/logger';

const NS_PER_SEC = 1_000_000_000n; // Use 'n' for BigInt

export class Sender {
  logger = null;
  options = {}


  constructor(options) {
    if (!('tag' in options)) {
      throw new Error("Tag is required");
    }
    this.options = options;
    this.logger = new FluentClient(this.options.tag, this.options);

  }

  send(data, type = 'unknown') {
    const msg = this._prepareData(data, type);
    this._sendMsg(msg)
  }

  error(data) {
    this.send(data, 'error')
  }

  message(data) {
    this.send(data, 'message')
  }

  system(data) {
    this.send(data, 'system')
  }

  _sendMsg(msg) {
    // console.log(`Sending message: ${JSON.stringify(msg)}`)
    // const time = this._getTime();
    this.logger.emit(msg, this._getTime()).then(() => {
      console.log(`Message sent successfully: ${JSON.stringify(msg)}`)
    }).catch((err) => {
      console.error('Failed to send message:', err);
    })
  }

  _getTime() {
    const now = Date.now();
    const seconds = Math.floor(now / 1000);
    const current_hrtime = hrtime.bigint();
    const nanoseconds = Number(current_hrtime % NS_PER_SEC);
    return new EventTime(seconds, nanoseconds)
  }

  _prepareData(data, type = 'unknown') {
    return {label: type, ...this._getData(data)}
  }

  _getData(data) {
    if (typeof data === 'string') {
      return {message: data}
    } else if (typeof data === 'object') {
      return data
    } else {
      throw new Error(`Unknown data type: ${typeof data} (${data})`)
    }
  }

  async close() {
    await this.logger.end()
  }
}
