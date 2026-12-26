// ============================================================
// ANIME MULTIVERSE CLASH 3D — Online Room Multiplayer Engine
// Supports:
//  1) Real Internet Online Rooms via PeerJS WebRTC (Custom Room Codes!)
//  2) Instant Local / 2-Tab Room Mode via BroadcastChannel (same PC test)
// ============================================================
window.AnimeArena = window.AnimeArena || {};

class NetworkManager {
  constructor() {
    this.peer = null;
    this.conn = null;
    this.bc = null;
    this.transport = 'peerjs'; // 'peerjs' | 'local'
    this.role = null;          // 'host' | 'guest'
    this.roomCode = '';
    this.connected = false;
    this.handlers = {};
    this.roomPrefix = 'anime-clash-3d-v1-';
  }

  on(event, fn) {
    this.handlers[event] = fn;
  }

  emit(event, payload) {
    if (this.handlers[event]) this.handlers[event](payload);
  }

  sanitizeCode(raw) {
    return (raw || '')
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 14);
  }

  generateRandomCode() {
    const words = ['SUNG', 'ARISE', 'GILG', 'FATE', 'SOLO', 'EA99', 'MONA', 'BABL', 'KAID', 'DRAG', 'ASTA', 'CLOV', 'LEVI', 'AOT9'];
    const prefix = words[Math.floor(Math.random() * words.length)];
    const num = Math.floor(10 + Math.random() * 89);
    return `${prefix}${num}`;
  }

  disconnect() {
    this.connected = false;
    if (this.conn) {
      try { this.conn.close(); } catch (_) {}
      this.conn = null;
    }
    if (this.peer) {
      try { this.peer.destroy(); } catch (_) {}
      this.peer = null;
    }
    if (this.bc) {
      try { this.bc.close(); } catch (_) {}
      this.bc = null;
    }
    this.role = null;
    this.roomCode = '';
  }

  // ---- CREATE ROOM (HOST) ----
  createRoom(rawCode, transport = 'peerjs') {
    this.disconnect();
    const code = this.sanitizeCode(rawCode) || this.generateRandomCode();
    this.roomCode = code;
    this.role = 'host';
    this.transport = transport;

    if (transport === 'local') {
      return this.setupLocalChannel(code, 'host');
    }

    if (typeof window.Peer === 'undefined') {
      this.emit('error', 'Không tải được thư viện PeerJS (kiểm tra mạng hoặc chuyển sang chế độ 2 Tab cùng máy).');
      return code;
    }

    this.emit('status', `Đang khởi tạo phòng Online [${code}]...`);
    const peerId = this.roomPrefix + code;

    try {
      this.peer = new window.Peer(peerId, {
        debug: 0,
        config: {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' }
          ]
        }
      });

      this.peer.on('open', () => {
        this.emit('room_created', { code, transport: 'peerjs' });
        this.emit('status', `Phòng [${code}] đã mở! Gửi mã này cho bạn bè để vào chơi.`);
      });

      this.peer.on('connection', (conn) => {
        if (this.conn && this.connected) {
          conn.close();
          return;
        }
        this.conn = conn;
        this.bindPeerConnection(conn);
      });

      this.peer.on('error', (err) => {
        if (err && err.type === 'unavailable-id') {
          this.emit('error', `Mã phòng [${code}] đang có người dùng! Hãy chọn mã phòng khác.`);
        } else {
          this.emit('error', `Lỗi kết nối Online: ${err ? err.message || err.type : 'Không rõ'}.`);
        }
      });
    } catch (e) {
      this.emit('error', `Không thể tạo phòng Online: ${e.message}`);
    }
    return code;
  }

  // ---- JOIN ROOM (GUEST) ----
  joinRoom(rawCode, transport = 'peerjs') {
    this.disconnect();
    const code = this.sanitizeCode(rawCode);
    if (!code) {
      this.emit('error', 'Vui lòng nhập mã phòng hợp lệ!');
      return;
    }
    this.roomCode = code;
    this.role = 'guest';
    this.transport = transport;

    if (transport === 'local') {
      this.setupLocalChannel(code, 'guest');
      return;
    }

    if (typeof window.Peer === 'undefined') {
      this.emit('error', 'Không tải được PeerJS! Hãy kiểm tra kết nối Internet.');
      return;
    }

    this.emit('status', `Đang tìm và kết nối vào phòng [${code}]...`);
    try {
      this.peer = new window.Peer(undefined, {
        debug: 0,
        config: {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' }
          ]
        }
      });

      this.peer.on('open', () => {
        const targetId = this.roomPrefix + code;
        const conn = this.peer.connect(targetId, { reliable: true });
        this.conn = conn;
        this.bindPeerConnection(conn);
      });

      this.peer.on('error', (err) => {
        if (err && err.type === 'peer-unavailable') {
          this.emit('error', `Không tìm thấy phòng [${code}]! Kiểm tra lại mã phòng hoặc bảo chủ phòng mở phòng trước.`);
        } else {
          this.emit('error', `Lỗi vào phòng: ${err ? err.message || err.type : 'Không rõ'}.`);
        }
      });
    } catch (e) {
      this.emit('error', `Không thể kết nối: ${e.message}`);
    }
  }

  bindPeerConnection(conn) {
    conn.on('open', () => {
      this.connected = true;
      this.emit('connected', { role: this.role, code: this.roomCode, transport: 'peerjs' });
    });

    conn.on('data', (msg) => {
      if (msg && msg.type) this.emit('message', msg);
    });

    conn.on('close', () => {
      this.connected = false;
      this.emit('disconnected', 'Đối thủ đã rời khỏi phòng.');
    });

    conn.on('error', (err) => {
      this.emit('error', `Mất kết nối P2P: ${err ? err.message : ''}`);
    });
  }

  // ---- LOCAL 2-TAB BROADCASTCHANNEL ROOMS (INSTANT SAME-PC TEST) ----
  setupLocalChannel(code, role) {
    if (typeof BroadcastChannel === 'undefined') {
      this.emit('error', 'Trình duyệt không hỗ trợ BroadcastChannel.');
      return code;
    }
    this.bc = new BroadcastChannel(this.roomPrefix + code);
    this.bc.onmessage = (ev) => {
      const msg = ev.data;
      if (!msg || msg._sender === role) return;

      if (msg.type === 'local_hello' && role === 'host') {
        this.connected = true;
        this.bc.postMessage({ type: 'local_welcome', _sender: 'host' });
        this.emit('connected', { role: 'host', code, transport: 'local' });
        return;
      }
      if (msg.type === 'local_welcome' && role === 'guest') {
        this.connected = true;
        this.emit('connected', { role: 'guest', code, transport: 'local' });
        return;
      }
      if (msg.type === 'local_bye') {
        this.connected = false;
        this.emit('disconnected', 'Đối thủ đã rời phòng.');
        return;
      }
      this.emit('message', msg);
    };

    if (role === 'host') {
      this.emit('room_created', { code, transport: 'local' });
      this.emit('status', `Phòng 2-Tab [${code}] đã mở! Mở thêm 1 tab khác của game và nhập mã [${code}].`);
    } else {
      this.emit('status', `Đang kết nối tới Tab chủ phòng [${code}]...`);
      this.bc.postMessage({ type: 'local_hello', _sender: 'guest' });
    }
    return code;
  }

  send(data) {
    if (!this.connected) return;
    if (this.transport === 'local' && this.bc) {
      this.bc.postMessage({ ...data, _sender: this.role });
    } else if (this.conn && this.conn.open) {
      try {
        this.conn.send(data);
      } catch (_) {}
    }
  }

  sendLobby(charId, arenaId, ready) {
    this.send({ type: 'lobby', charId, arenaId, ready });
  }

  sendStartMatch(hostChar, guestChar, arenaId) {
    this.send({ type: 'start_match', hostChar, guestChar, arenaId });
  }

  sendState(fighter) {
    this.send({
      type: 'state',
      x: fighter.pos.x,
      y: fighter.pos.y,
      z: fighter.pos.z,
      vx: fighter.vel.x,
      vy: fighter.vel.y,
      vz: fighter.vel.z,
      yaw: fighter.yaw,
      hp: fighter.hp,
      energy: fighter.energy,
      anim: fighter.anim,
      blocking: fighter.blocking,
      charging: !!fighter.charging,
      awakened: fighter.awakenedTimer > 0,
      formIndex: fighter.formIndex || 0,
      gilgameshImmortal: fighter.gilgameshImmortalTimer || 0,
      onGround: fighter.onGround
    });
  }

  sendTransform(formIndex) {
    this.send({ type: 'transform', formIndex });
  }

  sendSkill(slot, pos, yaw) {
    this.send({
      type: 'skill',
      slot,
      x: pos.x,
      y: pos.y,
      z: pos.z,
      yaw
    });
  }

  sendHit(damage, kbVec, stun, isHeavy) {
    this.send({
      type: 'hit',
      damage,
      kb: [kbVec.x, kbVec.y, kbVec.z],
      stun,
      isHeavy
    });
  }

  sendRematch() {
    this.send({ type: 'rematch' });
  }
}

window.AnimeArena.NetworkManager = NetworkManager;
