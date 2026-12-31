import historyFs from 'node:fs';
import { createRequire as historyRequire } from 'node:module';

// Rebuildable local history. The JSON checkpoint remains portable to older clients.
export class MessageHistory {
  constructor(file) {
    const { DatabaseSync } = historyRequire(import.meta.url)('node:sqlite');
    historyFs.closeSync(historyFs.openSync(file, 'a', 0o600));
    this.db = new DatabaseSync(file);
    try {
      this.db.exec(`
        PRAGMA cache_size=-1024;
        PRAGMA secure_delete=ON;
        CREATE TABLE IF NOT EXISTS messages (
          id TEXT UNIQUE NOT NULL, peer TEXT NOT NULL, body TEXT NOT NULL, payload TEXT NOT NULL
        );
        CREATE VIRTUAL TABLE IF NOT EXISTS message_fts USING fts5(
          body, content='messages', tokenize='unicode61 remove_diacritics 2'
        );
        CREATE TRIGGER IF NOT EXISTS msg_insert AFTER INSERT ON messages BEGIN
          INSERT INTO message_fts(rowid,body) VALUES(new.rowid,new.body);
        END;
        CREATE TRIGGER IF NOT EXISTS msg_delete AFTER DELETE ON messages BEGIN
          INSERT INTO message_fts(message_fts,rowid,body) VALUES('delete',old.rowid,old.body);
        END;
        CREATE TRIGGER IF NOT EXISTS msg_edit AFTER UPDATE ON messages WHEN old.body != new.body BEGIN
          INSERT INTO message_fts(message_fts,rowid,body) VALUES('delete',old.rowid,old.body);
          INSERT INTO message_fts(rowid,body) VALUES(new.rowid,new.body);
        END;
      `);
      this.db.exec("INSERT INTO message_fts(message_fts,rank) VALUES('secure-delete',1)");
      this.write = this.db.prepare(`INSERT INTO messages(id,peer,body,payload) VALUES(?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET peer=excluded.peer, body=excluded.body, payload=excluded.payload
        WHERE payload != excluded.payload OR body != excluded.body OR peer != excluded.peer`);
      this.ids = this.db.prepare('SELECT id FROM messages');
      this.remove = this.db.prepare('DELETE FROM messages WHERE id=?');
      this.find = this.db.prepare(`SELECT m.id FROM message_fts f JOIN messages m ON m.rowid=f.rowid
        WHERE message_fts MATCH ? AND m.peer=? LIMIT 1000`);
    } catch (error) { this.db.close(); throw error; }
  }

  sync(messages) {
    const missing = new Set(this.ids.all().map(r => r.id));
    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const m of messages) {
        if (!m?.id) continue;
        const peer = m.groupId ? 'group:' + m.groupId : m.direct ? m.peerId : m.channelId || 'personal';
        const body = [m.author, m.text, m.file?.name, m.card?.title, m.preview?.title, m.preview?.description].filter(Boolean).join(' ');
        this.write.run(m.id, peer || '', body, JSON.stringify(m));
        missing.delete(m.id);
      }
      for (const id of missing) this.remove.run(id);
      this.db.exec('COMMIT');
    } catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }

  search(peer, query) {
    const terms = String(query || '').slice(0, 256).match(/[\p{L}\p{N}\p{M}]+/gu);
    if (!terms || !peer) return [];
    const match = terms.slice(0, 12).map(t => '"' + t + '"*').join(' AND ');
    return this.find.all(match, peer).map(r => r.id);
  }

  close() { this.db.close(); }
}
