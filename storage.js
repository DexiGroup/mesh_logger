import Database from "better-sqlite3";
import logger from "./logger.js";

// DDL: таблица сырых сообщений
const SQL_CREATE_MESSAGES = `
  CREATE TABLE IF NOT EXISTS messages (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    transfer_id TEXT    NOT NULL,
    timestamp   INTEGER NOT NULL,  -- Unix-время в миллисекундах (Date.now())
    raw         BLOB    NOT NULL   -- бинарные данные сообщения как есть
  )
`;

// DDL: таблица заголовков, разобранных meshParser
const SQL_CREATE_HEADERS = `
  CREATE TABLE IF NOT EXISTS headers (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    message_id   INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    length       INTEGER NOT NULL,  -- поле Length из заголовка
    packet_type  INTEGER NOT NULL,  -- поле PacketType
    dest_addr    TEXT    NOT NULL,  -- поле DestAddr (hex-строка)
    source_addr  TEXT    NOT NULL,  -- поле SourceAddr (hex-строка)
    final_source TEXT    NOT NULL,  -- поле FinalSource (hex-строка)
    final_dest   TEXT    NOT NULL,  -- поле FinalDest (hex-строка)
    challenge    INTEGER NOT NULL   -- поле Challenge (UInt32LE)
  )
`;

export class Storage {
  /** @type {import('better-sqlite3').Database} */
  #db = null;
  #saveTransaction

  /** Подготовленные стейтменты (lazy-init после migrate) */
  #stmtInsertMessage = null;
  #stmtInsertHeader  = null;

  constructor(dbPath) {
    this.#db = new Database(dbPath);
    this.#configurePragmas();
    this.#migrate();
    this.#prepareStatements();

    /**
     * Транзакционное сохранение: сначала messages, затем headers.
     * better-sqlite3 транзакции — синхронные и атомарные.
     */
    this.#saveTransaction = this.#db.transaction(({ transferId, raw, header }) => {
      // 1. Вставляем сырое сообщение
      const { lastInsertRowid: messageId } = this.#stmtInsertMessage.run({
        transferId,
        timestamp: Date.now(),
        raw,           // Buffer автоматически сохраняется как BLOB
      });

      // 2. Вставляем разобранный заголовок, связывая с messages.id
      this.#stmtInsertHeader.run({
        messageId,
        length:      header.Length,
        packetType:  header.PacketType,
        destAddr:    header.DestAddr,
        sourceAddr:  header.SourceAddr,
        finalSource: header.FinalSource,
        finalDest:   header.FinalDest,
        challenge:   header.Challenge,
      });
    });
  }

  // ---------------------------------------------------------------------------
  // Публичный API
  // ---------------------------------------------------------------------------

  /**
   * Сохраняет сообщение и его заголовок в одной транзакции.
   *
   * @param {object} params
   * @param {string}          params.transferId  - идентификатор передачи из listener
   * @param {Buffer}          params.raw         - исходный бинарный буфер
   * @param {{ header: object }} params.header   - объект заголовка из meshParser
   */
  saveMessage({ transferId, raw, header }) {
    try {
      this.#saveTransaction({ transferId, raw, header });
    } catch (err) {
      logger.error(err, 'Failed to save message to database');
    }
  }

  // ---------------------------------------------------------------------------
  // Приватные методы
  // ---------------------------------------------------------------------------

  /** Настройка PRAGMA для производительности и надёжности */
  #configurePragmas() {
    try {
      this.#db.pragma('journal_mode = WAL');   // write-ahead log — лучше для параллельного чтения
      this.#db.pragma('foreign_keys = ON');    // включаем поддержку внешних ключей
      this.#db.pragma('busy_timeout = 5000');  // ждём до 5 с при блокировке
    } catch (err) {
      logger.error(err, 'Failed to configure SQLite pragmas');
    }
  }

  /** Создание таблиц, если они ещё не существуют */
  #migrate() {
    this.#db.exec(SQL_CREATE_MESSAGES);
    this.#db.exec(SQL_CREATE_HEADERS);
    logger.info('Database schema is ready');
  }

  /** Кэширование подготовленных стейтментов (один раз при старте) */
  #prepareStatements() {
    this.#stmtInsertMessage = this.#db.prepare(`
      INSERT INTO messages (transfer_id, timestamp, raw)
      VALUES (@transferId, @timestamp, @raw)
    `);

    this.#stmtInsertHeader = this.#db.prepare(`
      INSERT INTO headers
        (message_id, length, packet_type, dest_addr, source_addr, final_source, final_dest, challenge)
      VALUES
        (@messageId, @length, @packetType, @destAddr, @sourceAddr, @finalSource, @finalDest, @challenge)
    `);
  }

}
