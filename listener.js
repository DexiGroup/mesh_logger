import {SerialPort} from 'serialport'

import { D2Parser } from './parser.js'
import {EventEmitter} from 'events'

const RECONNECT_INTERVAL_MS = 2_000; // 1 second

export class Listener extends EventEmitter {
  serialPort = null;
  options = {}

  _shouldReconnect = true
  _reconnectTimer = null

  constructor(options) {
    super()
    if (!('path' in options)) {
      throw new Error("Path is required");
    }
    if (!('baudRate' in options)) {
      throw new Error("baudRate is required");
    }
    this.options = options;

  }

  async open() {
    if (this.serialPort && this.serialPort.isOpen) {
      return
    }

    // clear any pending reconnect timer
    if (this._reconnectTimer) {
      clearTimeout(this._reconnectTimer)
      this._reconnectTimer = null
    }
    try {
      this.serialPort = new SerialPort({...this.options, autoOpen: false});
      await new Promise((resolve, reject) => {
        this.serialPort.open((err) => {
          if (err) {
            return reject(err);
          }
          resolve();
        });
      })

      const parser = this.serialPort.pipe(new D2Parser())
      parser.on('data', this._onData)
      this.serialPort.on('data', (data) => {
        console.log(`raw data received: ${data.toString('hex')}`)
      })
      this.serialPort.on('error', this._onError)
      this.serialPort.on('close', this._onClose)
      this.emit('open')
    } catch (err) {
      await this._handleClose(false).catch(() => {      })
      throw err
    }


  }

  _onData = (data) => {
    this.emit('data', data)
  }

  _onError = (err) => {
    this.emit('error', err)
    this._handleClose(false).catch(() => {
    })
  }

  _onClose = (err) => {
    this.emit('close', err)
    this._handleClose(false).catch(() => {
    })
  }

  async close() {
    this._shouldReconnect = false
    await this._handleClose(true)
  }

  async _handleClose(stopReconnect) {
    // remove pending timer if any
    if (this._reconnectTimer) {
      clearTimeout(this._reconnectTimer)
      this._reconnectTimer = null
    }

    if (!this.serialPort) {
      if (!stopReconnect && this._shouldReconnect) {
        this._scheduleReconnect()
      }
      return
    }

    // remove listeners first to avoid re-entry
    try {
      this.serialPort.removeListener('data', this._onData)
      this.serialPort.removeListener('error', this._onError)
      this.serialPort.removeListener('close', this._onClose)
    } catch (e) {
      // ignore if removeListener not supported or already removed
    }

    // close if open
    try {
      if (this.serialPort.isOpen) {
        await new Promise((resolve) => {
          this.serialPort.close(() => resolve())
        })
      }
    } catch (e) {
      // ignore close errors but emit
      this.emit('error', e)
    } finally {
      this.serialPort = null
    }

    if (!stopReconnect && this._shouldReconnect) {
      this._scheduleReconnect()
    }
  }

  _scheduleReconnect() {
    if (this._reconnectTimer) return
    this._reconnectTimer = setTimeout(() => {
      this._reconnectTimer = null
      // open may throw; let its errors be emitted / handled by caller
      this.open().catch(() => {
      })
    }, RECONNECT_INTERVAL_MS)
  }

}
