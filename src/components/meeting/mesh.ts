"use client";

import type { SoundRef } from "@/lib/sounds";
import type { ChatMessage } from "@/lib/chat-types";
import { audioConstraints, getPrefs, videoConstraints } from "@/lib/prefs";
import type { Role } from "./call-ui";

/**
 * Sunucusuz görüşme motoru: her tarayıcı odadaki diğerlerine doğrudan WebRTC ile bağlanır (mesh).
 * Bağlantı kurmak için gereken kısa mesajlar (SDP teklif/cevap, ağ adayları) Next.js'teki /sync uç noktası
 * üzerinden gider; ses ve görüntü sunucudan hiç geçmez.
 *
 * "Kibar eş" (perfect negotiation) yöntemi: iki taraf aynı anda teklif yaparsa, kimliği küçük olan geri çekilir.
 */

/** watching: bu kişinin izlediği yayıncılar (eş kimlikleri). Yayın yalnızca izleyenlere gönderilir. */
type PeerState = { mic?: boolean; cam?: boolean; screen?: boolean; hand?: boolean; camStream?: string; screenStream?: string; watching?: string[] };
type RemoteInfo = { id: string; identity: string; name: string; role: Role; state: PeerState };
type Signal = { id: number; from: string; kind: string; data: unknown };
type SyncResponse = { me: { role: Role }; peers: RemoteInfo[]; signals: Signal[]; cursor: number };

/** link: doğrudan bağlantının durumu ("none": bağlantı gerekmiyor, ör. sahnede iki dinleyici). */
export type RemotePeer = RemoteInfo & {
  camStream: MediaStream | null; screenStream: MediaStream | null; speaking: boolean;
  link: "none" | "connecting" | "connected" | "failed";
};
export type MeshSnapshot = {
  status: "connecting" | "connected" | "reconnecting";
  role: Role;
  mic: boolean; cam: boolean; screen: boolean; hand: boolean;
  watching: string[];
  localCam: MediaStream | null; localScreen: MediaStream | null; localSpeaking: boolean;
  peers: RemotePeer[];
};
export type MeshEvent = { type: "kicked" } | { type: "lost" } | { type: "muted" } | { type: "chat"; message: ChatMessage } | { type: "error"; text: string } | { type: "sound"; sound: SoundRef };

type Link = {
  pc: RTCPeerConnection;
  polite: boolean;
  makingOffer: boolean;
  ignoreOffer: boolean;
  queue: Promise<void>;
  streams: Map<string, MediaStream>;
  createdAt: number;
};

/** Bu süre içinde kurulamayan bağlantı "kurulamadı" sayılır (ağ doğrudan bağlantıya izin vermiyor olabilir). */
const LINK_TIMEOUT_MS = 20_000;

const FAST_MS = 400;   // bağlantı kurulurken
const SLOW_MS = 2000;  // sakin dönemde
const LOST_MS = 25_000;

export class Mesh {
  private snap: MeshSnapshot;
  private listeners = new Set<() => void>();
  private eventHandlers = new Set<(e: MeshEvent) => void>();
  private links = new Map<string, Link>();
  private remote = new Map<string, RemoteInfo>();
  private outbox: { to: string; kind: string; data: unknown }[] = [];
  private cursor: number;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private syncing = false;
  private stopped = false;
  private lastOk = Date.now();
  private busyUntil = 0;
  private camStream = new MediaStream();
  private screenStream: MediaStream | null = null;
  private audio: { ctx: AudioContext; analysers: Map<string, { an: AnalyserNode; src: MediaStreamAudioSourceNode; track: MediaStreamTrack }>; timer: ReturnType<typeof setInterval> } | null = null;
  private speaking = new Set<string>();

  constructor(private opts: {
    code: string; token: string; peerId: string; role: Role; cursor: number; iceServers: RTCIceServer[];
    mic: boolean; cam: boolean; micId?: string; camId?: string;
  }) {
    this.cursor = opts.cursor;
    this.snap = {
      status: "connecting", role: opts.role, mic: false, cam: false, screen: false, hand: false, watching: [],
      localCam: null, localScreen: null, localSpeaking: false, peers: [],
    };
  }

  /* ───────── Dışarıya açık yüz ───────── */

  subscribe = (cb: () => void) => { this.listeners.add(cb); return () => { this.listeners.delete(cb); }; };
  getSnapshot = () => this.snap;
  onEvent(cb: (e: MeshEvent) => void) { this.eventHandlers.add(cb); return () => { this.eventHandlers.delete(cb); }; }

  private started = false;
  private pendingLeave: ReturnType<typeof setTimeout> | undefined;

  async start() {
    // React geliştirme modunda bileşen kapatılıp hemen yeniden açılır: bekleyen ayrılmayı iptal et
    if (this.pendingLeave) { clearTimeout(this.pendingLeave); this.pendingLeave = undefined; return; }
    if (this.started || this.stopped) return;
    this.started = true;
    if (this.canSpeak) {
      if (this.opts.mic) await this.enableMic(true).catch(() => this.emit({ type: "error", text: "Mikrofona erişilemedi" }));
      if (this.opts.cam) await this.enableCam(true).catch(() => this.emit({ type: "error", text: "Kameraya erişilemedi" }));
    }
    this.startAudioMeter();
    window.addEventListener("pagehide", this.onPageHide);
    void this.tick();
  }

  /** Bileşen kapanırken: hemen yeniden açılmazsa ayrıl. */
  leaveSoon() {
    clearTimeout(this.pendingLeave);
    this.pendingLeave = setTimeout(() => { this.pendingLeave = undefined; this.leave(); }, 100);
  }

  /** Görüşmeden ayrıl: sunucuya haber ver, bağlantıları ve cihazları kapat. */
  leave() {
    if (this.stopped) return;
    this.sendLeave();
    this.stop();
  }

  async toggleMic() {
    try { await this.enableMic(!this.snap.mic); } catch { this.emit({ type: "error", text: "Mikrofona erişilemedi" }); }
  }
  async toggleCam() {
    try { await this.enableCam(!this.snap.cam); } catch { this.emit({ type: "error", text: "Kameraya erişilemedi" }); }
  }
  async toggleScreen() {
    if (this.screenStream) return this.stopScreen();
    try {
      // Ekran paylaşımı: en fazla 1080p / 15 kare/sn. "detail": yazılar net kalsın, gerekirse kare hızı düşsün.
      // (Sınırsız almak çözünürlüğe göre 4K/60'a kadar çıkıp hem gönderende hem alanda kasmaya yol açıyordu.)
      const s = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 15, max: 30 }, width: { max: 1920 }, height: { max: 1080 } },
        audio: true,
      });
      const v = s.getVideoTracks()[0];
      if (v && "contentHint" in v) v.contentHint = "detail";
      this.screenStream = s;
      s.getVideoTracks()[0]?.addEventListener("ended", () => this.stopScreen());
      this.set({ screen: true, localScreen: s });
      this.refreshSenders();
      this.kick();
    } catch { /* kullanıcı vazgeçti */ }
  }
  setHand(v: boolean) { this.set({ hand: v }); this.kick(); }

  /** Bir yayını izlemeye başla / bırak. Yayıncı bunu nabızdan görüp görüntüyü göndermeye başlar / keser. */
  watch(peerId: string, on: boolean) {
    const w = new Set(this.snap.watching);
    if (on) w.add(peerId); else w.delete(peerId);
    this.set({ watching: [...w] });
    this.kick();
  }

  /* ───────── Yerel cihazlar ───────── */

  private get canSpeak() { return this.snap.role !== "listener"; }

  private async enableMic(on: boolean) {
    let track = this.camStream.getAudioTracks()[0];
    if (on && !track) {
      const s = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints(getPrefs(), this.opts.micId) });
      track = s.getAudioTracks()[0];
      this.camStream.addTrack(track);
      this.refreshSenders();
      this.watchLevel("local", track);
    }
    // Kapatmak parçayı durdurmaz, yalnızca susturur (anında geri açılır, yeniden pazarlık gerekmez)
    if (track) track.enabled = on;
    this.set({ mic: on && !!track });
    this.kick();
  }

  private async enableCam(on: boolean) {
    const cur = this.camStream.getVideoTracks()[0];
    if (on && !cur) {
      const s = await navigator.mediaDevices.getUserMedia({ video: videoConstraints(getPrefs(), this.opts.camId) });
      this.camStream.addTrack(s.getVideoTracks()[0]);
    } else if (!on && cur) {
      // Kamerayı gerçekten kapat (ışığı sönsün)
      cur.stop();
      this.camStream.removeTrack(cur);
    }
    this.set({ cam: on, localCam: this.cloneCam() });
    this.refreshSenders();
    this.kick();
  }

  private stopScreen() {
    this.screenStream?.getTracks().forEach((t) => t.stop());
    this.screenStream = null;
    this.set({ screen: false, localScreen: null });
    this.refreshSenders();
    this.kick();
  }

  /** React yeni bir akış nesnesi görsün diye (aynı nesne değişince <video> güncellenmez). */
  private cloneCam() {
    return this.camStream.getTracks().length ? new MediaStream(this.camStream.getTracks()) : null;
  }

  private stopLocalMedia() {
    this.camStream.getTracks().forEach((t) => { t.stop(); this.camStream.removeTrack(t); });
    this.screenStream?.getTracks().forEach((t) => t.stop());
    this.screenStream = null;
    this.unwatchLevel("local");
    this.set({ mic: false, cam: false, screen: false, localCam: null, localScreen: null });
  }

  /* ───────── Sunucuyla nabız ───────── */

  private kick() {
    // Yeni bir şey var: beklemeden gönder
    this.busyUntil = Date.now() + 5000;
    this.schedule(30);
  }

  private schedule(ms: number) {
    if (this.stopped) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.tick(), ms);
  }

  private async tick() {
    if (this.stopped) return;
    if (this.syncing) { this.schedule(50); return; }
    this.syncing = true;
    const out = this.outbox.splice(0);
    try {
      const r = await fetch(`/api/rooms/${this.opts.code}/sync`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          token: this.opts.token, after: this.cursor, out,
          state: {
            mic: this.snap.mic, cam: this.snap.cam, screen: this.snap.screen, hand: this.snap.hand,
            camStream: this.camStream.id, screenStream: this.screenStream?.id,
            // Ayrılmış yayıncıları listeden düş
            watching: this.snap.watching.filter((id) => this.remote.has(id)),
          },
        }),
      });
      if (r.status === 410) { this.emit({ type: "kicked" }); this.stop(); return; }
      if (r.status === 401) { this.emit({ type: "lost" }); this.stop(); return; }
      if (r.status === 429) { // çok sık: biraz yavaşla, bağlantı kopmuş sayma
        this.outbox.unshift(...out);
        this.syncing = false;
        this.schedule(1000);
        return;
      }
      if (!r.ok) throw new Error(String(r.status));
      const d: SyncResponse = await r.json();
      this.lastOk = Date.now();
      this.cursor = d.cursor;
      await this.apply(d);
      if (d.signals.length) this.busyUntil = Date.now() + 5000;
    } catch {
      this.outbox.unshift(...out); // sonra yeniden dene
      if (Date.now() - this.lastOk > LOST_MS) { this.emit({ type: "lost" }); this.leave(); return; }
      if (this.snap.status === "connected") this.set({ status: "reconnecting" });
    } finally {
      this.syncing = false;
    }
    const negotiating = [...this.links.values()].some((l) => l.pc.connectionState !== "connected");
    this.schedule(this.outbox.length ? 30 : Date.now() < this.busyUntil || negotiating ? FAST_MS : SLOW_MS);
  }

  private async apply(d: SyncResponse) {
    // Rolüm değişti mi? (sahnede söz verildi / alındı)
    if (d.me.role !== this.snap.role) {
      const wasSpeaker = this.canSpeak;
      this.set({ role: d.me.role });
      if (wasSpeaker && !this.canSpeak) this.stopLocalMedia();
      this.refreshSenders();
    }

    // Kimin yayınımı izlediği değiştiyse göndereceklerimi güncelle
    const watchers = (m: Map<string, RemoteInfo>) => [...m.values()].filter((p) => p.state.watching?.includes(this.opts.peerId)).map((p) => p.id).sort().join(",");
    const before = watchers(this.remote);
    this.remote = new Map(d.peers.map((p) => [p.id, p]));
    const watchersChanged = before !== watchers(this.remote);
    // Gerekli bağlantıları kur, gidenlerinkini kapat. Sahnede dinleyiciler birbirine bağlanmaz.
    for (const p of d.peers) if (this.needLink(p) && !this.links.has(p.id)) this.openLink(p.id);
    for (const [id] of this.links) {
      const p = this.remote.get(id);
      if (!p || !this.needLink(p)) this.closeLink(id);
    }
    if (watchersChanged && this.screenStream) this.refreshSenders();
    if (this.links.size !== this.lastLinkCount) { this.lastLinkCount = this.links.size; this.applyQuality(); }

    for (const s of d.signals) {
      if (s.kind === "chat") { this.emit({ type: "chat", message: s.data as ChatMessage }); continue; }
      if (s.kind === "sound") { this.emit({ type: "sound", sound: s.data as SoundRef }); continue; }
      if (s.kind === "mute") {
        if (this.snap.mic) { await this.enableMic(false).catch(() => {}); this.emit({ type: "muted" }); }
        continue;
      }
      if (s.from === this.opts.peerId) continue;
      let link = this.links.get(s.from);
      if (!link) {
        const p = this.remote.get(s.from);
        if (!p) continue; // artık odada değil
        link = this.openLink(s.from);
      }
      const l = link;
      l.queue = l.queue.then(() => this.handleSignal(s.from, l, s)).catch(() => {});
    }

    this.set({ status: "connected", peers: this.buildPeers() });
  }

  private needLink(p: RemoteInfo) {
    return this.canSpeak || p.role !== "listener";
  }

  private send(to: string, kind: string, data: unknown) {
    this.outbox.push({ to, kind, data });
    this.kick();
  }

  private sendLeave() {
    const body = JSON.stringify({ token: this.opts.token, leave: true });
    const url = `/api/rooms/${this.opts.code}/sync`;
    if (!navigator.sendBeacon?.(url, new Blob([body], { type: "text/plain" }))) {
      void fetch(url, { method: "POST", body, keepalive: true }).catch(() => {});
    }
  }

  private onPageHide = () => this.leave();

  /* ───────── WebRTC bağlantıları ───────── */

  private openLink(id: string): Link {
    const pc = new RTCPeerConnection({ iceServers: this.opts.iceServers });
    const link: Link = { pc, polite: this.opts.peerId < id, makingOffer: false, ignoreOffer: false, queue: Promise.resolve(), streams: new Map(), createdAt: Date.now() };
    this.links.set(id, link);

    pc.onnegotiationneeded = async () => {
      try {
        link.makingOffer = true;
        await pc.setLocalDescription();
        this.send(id, "sdp", pc.localDescription?.toJSON());
      } catch { /* bir sonraki pazarlıkta düzelir */ } finally {
        link.makingOffer = false;
      }
    };
    pc.onicecandidate = ({ candidate }) => { if (candidate) this.send(id, "ice", candidate.toJSON()); };
    pc.ontrack = ({ track, streams }) => {
      const stream = streams[0] ?? new MediaStream([track]);
      link.streams.set(stream.id, stream);
      if (track.kind === "audio") this.watchLevel(`${id}:${stream.id}`, track);
      const update = () => this.set({ peers: this.buildPeers() });
      stream.onremovetrack = update;
      track.onunmute = update;
      track.onended = update;
      update();
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed") pc.restartIce();
      if (pc.connectionState === "connected") this.applyQuality();
      this.set({ peers: this.buildPeers() });
    };

    this.refreshLink(link);
    return link;
  }

  private async handleSignal(from: string, link: Link, s: Signal) {
    const { pc } = link;
    if (s.kind === "sdp") {
      const desc = s.data as RTCSessionDescriptionInit;
      const collision = desc.type === "offer" && (link.makingOffer || pc.signalingState !== "stable");
      link.ignoreOffer = !link.polite && collision;
      if (link.ignoreOffer) return;
      await pc.setRemoteDescription(desc); // kibar taraf gerekirse kendi teklifini geri alır (rollback)
      if (desc.type === "offer") {
        await pc.setLocalDescription();
        this.send(from, "sdp", pc.localDescription?.toJSON());
      }
      this.applyQuality(); // yeni eklenen görüntü parçaları da sınır alsın
    } else if (s.kind === "ice") {
      try { await pc.addIceCandidate(s.data as RTCIceCandidateInit); } catch (e) { if (!link.ignoreOffer) throw e; }
    }
  }

  private closeLink(id: string) {
    const l = this.links.get(id);
    if (!l) return;
    l.pc.close();
    for (const sid of l.streams.keys()) this.unwatchLevel(`${id}:${sid}`);
    this.links.delete(id);
  }

  /** Gönderdiğim parçaları güncel tut: eklenen parçayı ekle, kapananı çıkar (tarayıcı yeniden pazarlık başlatır). */
  private refreshSenders() {
    for (const l of this.links.values()) this.refreshLink(l);
  }

  private refreshLink(l: Link) {
    if (l.pc.connectionState === "closed") return;
    const want: [MediaStreamTrack, MediaStream][] = [];
    if (this.canSpeak) {
      for (const t of this.camStream.getTracks()) want.push([t, this.camStream]);
      // Yayın yalnızca izlemek isteyene gider (Discord'daki gibi; izlemeyenin hattı ve işlemcisi boşa yorulmaz)
      const remoteId = [...this.links.entries()].find(([, x]) => x === l)?.[0];
      const watcher = remoteId ? this.remote.get(remoteId)?.state.watching?.includes(this.opts.peerId) : false;
      if (this.screenStream && watcher) for (const t of this.screenStream.getTracks()) want.push([t, this.screenStream]);
    }
    const senders = l.pc.getSenders();
    for (const s of senders) if (s.track && !want.some(([t]) => t === s.track)) l.pc.removeTrack(s);
    for (const [t, stream] of want) {
      if (!senders.some((s) => s.track === t)) {
        l.pc.addTrack(t, stream);
      }
    }
  }

  private buildPeers(): RemotePeer[] {
    return [...this.remote.values()].map((p) => {
      const l = this.links.get(p.id);
      let camStream: MediaStream | null = null;
      let screenStream: MediaStream | null = null;
      if (l) {
        for (const s of l.streams.values()) {
          const live = s.getTracks().filter((t) => t.readyState === "live");
          if (!live.length) continue;
          if (p.state.screen && s.id === p.state.screenStream) screenStream = this.stable(s.id, live);
          else if (s.id === p.state.camStream || !camStream) camStream = this.stable(s.id, live);
        }
      }
      return { ...p, camStream, screenStream, speaking: this.speaking.has(p.id), link: this.linkStatus(p, l) };
    });
  }

  private linkStatus(p: RemoteInfo, l: Link | undefined): RemotePeer["link"] {
    if (!l) return "none";
    const st = l.pc.connectionState;
    if (st === "connected") return "connected";
    // Gönderecek ya da alacak bir şey yoksa bağlantı kurulmaz; bu bir hata değil
    const hasMedia = l.pc.getSenders().some((s) => s.track) || p.state.mic || p.state.cam || p.state.screen;
    if (st === "failed" || (hasMedia && Date.now() - l.createdAt > LINK_TIMEOUT_MS)) return "failed";
    return "connecting";
  }

  /**
   * Kişi arttıkça her kişiye giden görüntüyü küçült: herkes herkese ayrı gönderdiği için
   * toplam yükleme (upload) kişi sayısıyla çarpılır. Böylece 6–8 kişide de hat tıkanmaz.
   */
  private lastLinkCount = 0;
  private applyQuality() {
    const n = Math.max(1, this.links.size);
    const camBitrate = Math.round(Math.min(900_000, Math.max(150_000, 1_800_000 / n)));
    const camScale = n <= 2 ? 1 : n <= 4 ? 1.5 : 2;
    // Yayın: toplam yükleme ~3 Mbit/sn'yi geçmesin (herkes herkese ayrı gönderiyor)
    const screenBitrate = Math.round(Math.min(1_800_000, Math.max(400_000, 3_000_000 / n)));
    const screenTracks = this.screenStream?.getTracks() ?? [];
    for (const l of this.links.values()) {
      if (l.pc.connectionState !== "connected") continue;
      for (const sn of l.pc.getSenders()) {
        if (sn.track?.kind !== "video") continue;
        const screen = screenTracks.includes(sn.track);
        // Yayın açıkken kamera görüntüsü küçülür: hat yayına kalsın
        const cam = this.screenStream ? Math.min(camBitrate, 250_000) : camBitrate;
        void tuneSender(sn, screen ? screenBitrate : cam, screen ? 1 : this.screenStream ? Math.max(camScale, 2) : camScale, screen);
      }
    }
  }

  /** Parçalar değişmedikçe aynı akış nesnesini ver (yoksa <audio> sürekli yeniden başlar ve ses kesilir). */
  private streamCache = new Map<string, { sig: string; stream: MediaStream }>();
  private stable(id: string, tracks: MediaStreamTrack[]) {
    const sig = tracks.map((t) => t.id).sort().join(",");
    const c = this.streamCache.get(id);
    if (c?.sig === sig) return c.stream;
    const stream = new MediaStream(tracks);
    this.streamCache.set(id, { sig, stream });
    return stream;
  }

  /* ───────── Kim konuşuyor? ───────── */

  private startAudioMeter() {
    try {
      const ctx = new AudioContext();
      const analysers = new Map<string, { an: AnalyserNode; src: MediaStreamAudioSourceNode; track: MediaStreamTrack }>();
      const buf = new Uint8Array(512);
      const timer = setInterval(() => {
        const now = new Set<string>();
        for (const [key, a] of analysers) {
          if (a.track.readyState !== "live" || !a.track.enabled) continue;
          a.an.getByteTimeDomainData(buf);
          let sum = 0;
          for (const v of buf) sum += ((v - 128) / 128) ** 2;
          if (Math.sqrt(sum / buf.length) > 0.02) now.add(key === "local" ? "local" : key.split(":")[0]);
        }
        const changed = now.size !== this.speaking.size || [...now].some((k) => !this.speaking.has(k));
        if (changed) {
          this.speaking = now;
          this.set({ localSpeaking: now.has("local") && this.snap.mic, peers: this.buildPeers() });
        }
      }, 250);
      this.audio = { ctx, analysers, timer };
      for (const t of this.camStream.getAudioTracks()) this.watchLevel("local", t);
    } catch { /* ses ölçümü olmadan da çalışır */ }
  }

  private watchLevel(key: string, track: MediaStreamTrack) {
    if (!this.audio) return;
    this.unwatchLevel(key);
    const src = this.audio.ctx.createMediaStreamSource(new MediaStream([track]));
    const an = this.audio.ctx.createAnalyser();
    an.fftSize = 512;
    src.connect(an);
    this.audio.analysers.set(key, { an, src, track });
    void this.audio.ctx.resume().catch(() => {});
  }

  private unwatchLevel(key: string) {
    const a = this.audio?.analysers.get(key);
    if (!a) return;
    a.src.disconnect();
    this.audio?.analysers.delete(key);
  }

  /* ───────── Yardımcılar ───────── */

  private set(patch: Partial<MeshSnapshot>) {
    this.snap = { ...this.snap, ...patch };
    for (const cb of this.listeners) cb();
  }

  private emit(e: MeshEvent) { for (const cb of this.eventHandlers) cb(e); }

  private stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    window.removeEventListener("pagehide", this.onPageHide);
    for (const id of [...this.links.keys()]) this.closeLink(id);
    this.stopLocalMedia();
    if (this.audio) { clearInterval(this.audio.timer); void this.audio.ctx.close().catch(() => {}); this.audio = null; }
  }
}

/** Görüntü bit hızına üst sınır ve çözünürlük küçültme. */
async function tuneSender(sender: RTCRtpSender, maxBitrate: number, scale: number, screen = false) {
  try {
    const p = sender.getParameters();
    // Yayında netlik, kamerada akıcılık öncelikli
    (p as RTCRtpSendParameters & { degradationPreference?: string }).degradationPreference = screen ? "maintain-resolution" : "balanced";
    if (!p.encodings?.length) return; // pazarlık bitmeden ayarlanamaz; bağlanınca yeniden denenir
    if (p.encodings[0].maxBitrate === maxBitrate && p.encodings[0].scaleResolutionDownBy === scale) return;
    p.encodings[0].maxBitrate = maxBitrate;
    p.encodings[0].scaleResolutionDownBy = scale;
    await sender.setParameters(p);
  } catch { /* desteklenmiyorsa varsayılan */ }
}
