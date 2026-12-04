/**
 * The seam between the game and the network. A transport moves JSON between a
 * host and its guests and tells the truth about *who* sent each message:
 * identities are verified by the transport, never read from a payload.
 *
 * Roles are asymmetric on purpose. Only the host transport can send to
 * guests, and a guest only ever accepts messages the transport has verified
 * came from the room's host, so a guest cannot forge room state.
 */
export type Unsubscribe = () => void;

export interface TransportError {
  readonly code: string;
  readonly message: string;
}

export interface TransportIdentity {
  // Verified, persistent id of this participant. It is the `PlayerId`.
  readonly selfId: string;
  // Shareable id: guests join with it, and it pins who the host is.
  readonly roomId: string;
}

interface BaseTransport {
  readonly ready: Promise<TransportIdentity>;
  onError(handler: (error: TransportError) => void): Unsubscribe;
  close(): Promise<void>;
}

export interface HostTransport extends BaseTransport {
  readonly role: "host";
  // Resolves when the message has been handed to the connection; never rejects.
  sendToGuest(userId: string, message: unknown): Promise<void>;
  onGuestMessage(
    handler: (from: string, message: unknown) => void
  ): Unsubscribe;
  // Called for guests already present too (replay), then for new ones.
  onGuestJoin(handler: (userId: string) => void): Unsubscribe;
  onGuestLeave(handler: (userId: string) => void): Unsubscribe;
  // Cuts the user off at the transport level and refuses reconnects.
  ban(userId: string): void;
}

export interface GuestTransport extends BaseTransport {
  readonly role: "guest";
  // Verified host id, derived from the room id.
  readonly hostId: string;
  // Resolves when the message has been handed to the connection; never rejects.
  sendToHost(message: unknown): Promise<void>;
  // Only messages verified to come from the host are delivered.
  onHostMessage(handler: (message: unknown) => void): Unsubscribe;
  // Fires with the current state, then on every change.
  onHostPresence(handler: (online: boolean) => void): Unsubscribe;
}
