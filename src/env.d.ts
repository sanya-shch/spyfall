interface ImportMetaEnv {
  // JSON array of WebRTC ICE servers (STUN/TURN), e.g. `[{"urls":"stun:…"}]`.
  readonly VITE_ICE_SERVERS?: string;
  // JSON array of Nostr relay URLs, e.g. `["wss://relay.example.org"]`.
  readonly VITE_RELAY_URLS?: string;
}
