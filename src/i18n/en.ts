// A message is a string, or one string per plural form (selected by `count`).
export type Entry =
  | string
  | {
      readonly one?: string;
      readonly few?: string;
      readonly many?: string;
      readonly other: string;
    };

// English is the source of truth: other languages must define the same keys.
export const en = {
  "lang.label": "Language",
  "feedback.label": "Sounds and vibration",
  "feedback.on": "Sounds on",
  "feedback.off": "Sounds off",
  "loader.label": "Loading",

  "resume.title": "Unfinished game",
  "resume.activeTitle": "Your game is still running",
  "resume.return": "Back to the game",
  "resume.host": "Your room {code} is still open. Players can come back.",
  "resume.guest": "You were playing in room {code}.",
  "resume.continue": "Continue",
  "resume.discard": "Forget it",
  "resume.restoring": "Restoring your game…",
  "resume.failed":
    "Could not restore the game. It may have ended, or this browser can no longer host it.",

  "notFound.title": "Page not found",
  "notFound.home": "Go To Home",

  "home.host": "HOST GAME",
  "home.join": "JOIN GAME",

  "entry.username": "username",
  "entry.create": "Create Game",
  "entry.creating": "Creating…",
  "entry.minPlayers": "you need at least 3 players to play",
  "entry.networkError":
    "Could not reach the connection network. Check your internet and try again.",
  "entry.inviteLabel": "invite link",
  "entry.continue": "Continue",
  "entry.askInvite": "ask the host for the invite link",
  "entry.notInvite": "That does not look like an invite link.",
  "entry.invalidLink": "This invite link is not valid.",
  "entry.pasteAnother": "Paste another invite",
  "entry.join": "Join Game",
  "entry.joining": "Joining…",
  "entry.chooseName": "choose the name your friends will see",

  "modal.close": "Close",
  "modal.cancel": "Cancel",

  "room.code": "Room {code}",
  "room.hostLost":
    "Lost connection to the host. Waiting for them to come back…",
  "room.problem": "Connection problem: {error}",
  "room.leave": "Leave ↪",
  "room.closeRoom": "Close room ×",
  "room.leaveTitle": "Leave game",
  "room.leaveDescription":
    "Leave this game? You can join again with the invite link.",
  "room.leaveConfirm": "Leave",
  "room.closeTitle": "Close room",
  "room.closeDescription": "Close the room? Everyone will be disconnected.",
  "room.closeConfirm": "Close room",

  "invite.title": "Invite link",
  "invite.copy": "Copy link",
  "invite.copied": "Copied ✓",
  "invite.copiedStatus": "Link copied",
  "invite.share": "Share",
  "invite.qr": "QR code",
  "invite.qrLabel": "QR code of the invite link",

  "players.title": "Players",
  "players.host": "host",
  "players.nextRound": "next round",
  "players.you": "(you)",
  "players.online": "online",
  "players.offline": "offline",
  "players.points": { one: "{count} point", other: "{count} points" },
  "players.kick": "Kick",
  "players.vote": "Put to vote",

  "settings.title": "Settings",
  "settings.spies": "Spies",
  "settings.length": "Round length",
  "settings.minutesShort": "{count} min",
  "settings.shorter": "Shorter round",
  "settings.longer": "Longer round",
  "settings.spyCount": { one: "{count} spy", other: "{count} spies" },
  "settings.minutes": { one: "{count} minute", other: "{count} minutes" },
  "settings.summary": "{spies}, {minutes} per round",
  "settings.limits": "Minimum {min} players · up to {max}",

  "lobby.start": "Start game →",
  "lobby.needMore": {
    one: "need {count} more player to begin",
    other: "need {count} more players to begin",
  },
  "lobby.waiting": "Waiting for the host to start the game…",
  "lobby.kickTitle": "Kick player",
  "lobby.kickDescription":
    "Kick {name}? They will be banned from this room and cannot join again.",
  "lobby.kickConfirm": "Kick player",

  "round.spectator": "A round is running. You will play in the next one. ⏱️",
  "round.spyCard": "YOU ARE THE SPY!",
  "round.timer": "Time left in the round",
  "round.paused": "paused",
  "round.locations": "Possible locations",
  "round.guess": "Guess the location",
  "round.end": "End round ↬",
  "round.endTitle": "End round",
  "round.endDescription": "End this round without points for anyone?",
  "round.endConfirm": "End round",
  "round.accuseTitle": "Put to vote",
  "round.accuseDescription": "Are you sure you want to put {name} to the vote?",
  "round.accuseConfirm": "Put to vote",

  "guess.title": "Where are we?",
  "guess.confirm":
    "Guess “{place}”? If you are wrong, the civilians win the round.",
  "guess.yes": "Yes, guess",
  "guess.back": "Back",

  "vote.title": "Is {name} the spy?",
  "vote.description":
    "{accuser} put {accused} to the vote. The vote only passes if everyone says “spy”.",
  "vote.timer": "Time left to vote",
  "vote.list": "Votes",
  "vote.spy": "spy",
  "vote.notSpy": "not a spy",
  "vote.pending": "…",
  "vote.accused": "Everyone is voting on you. Stay calm. 😅",
  "vote.spectator": "Watching this one from the sidelines.",
  "vote.voted": "You voted “{ballot}”. Waiting for the others…",
  "vote.buttonSpy": "Spy",
  "vote.buttonNotSpy": "Not a spy",

  "result.title": "Last round",
  "result.location": "Location",
  "result.spy": { one: "Spy", other: "Spies" },
  "result.points": "Points earned",
  "result.timeUp": "Time ran out. The spy gets away.",
  "result.voteCaughtSpy": "{name} was the spy and got caught.",
  "result.voteWrongPerson": "{name} was innocent. The spy wins.",
  "result.spyGuessedRight": "{name} guessed the location. The spy wins.",
  "result.spyGuessedWrong": "{name} guessed wrong. The civilians win.",
  "result.hostAborted": "The host ended the round.",
  "result.spyLeft": "The spy left, so the round was cancelled.",
  "result.notEnoughPlayers":
    "Too few players were left, so the round was cancelled.",

  "status.connecting":
    "Looking for the host… If this takes long, ask them to keep their tab open.",
  "status.slow":
    "Still looking for the host. Check that their tab is open and that your network allows direct connections (some VPNs and strict networks block them).",
  "status.reconnect": "Try again",
  "status.cancel": "Cancel",
  "status.back": "Back to start",
  "status.retryLabel": "another name",
  "status.retry": "Try again",
  "status.kicked": "The host removed you from this room.",
  "status.left": "You left the room.",
  "status.closed": "The host closed the room.",
  "status.rejected": "The host did not let you in.",
  "status.error": "The connection to the room failed.",
  "status.unknown": "Something went wrong.",

  "toast.joined": "{name} joined.",
  "toast.left": "{name} left.",
  "toast.kicked": "{name} was removed.",
  "toast.voteFailed": "The vote failed. The round goes on.",
  "toast.voteCancelled": "The vote was cancelled.",
  "toast.points": {
    one: "You earned {count} point.",
    other: "You earned {count} points.",
  },
  "toast.someone": "someone",

  "error.invalidRoom": "That room is not valid.",
  "error.invalidPlayerId": "Your identity could not be verified.",
  "error.invalidName": "Pick a name of 1–15 characters.",
  "error.nameTaken": "That name is already taken in this room.",
  "error.roomFull": "The room is full.",
  "error.banned": "You were removed from this room.",
  "error.notAPlayer": "You are not in this room.",
  "error.notParticipant": "You are not part of the current round.",
  "error.notHost": "Only the host can do that.",
  "error.notSpy": "Only the spy can do that.",
  "error.wrongPhase": "That is not possible right now.",
  "error.notEnoughPlayers": "Not enough players yet.",
  "error.invalidDeal": "The round could not be dealt. Try again.",
  "error.invalidTarget": "That player cannot be chosen.",
  "error.invalidSettings": "Those settings are not allowed.",
  "error.accusedCannotVote": "You cannot vote on yourself.",
  "error.alreadyVoted": "You have already voted.",
  "error.unknownLocation": "That location is not on the list.",
  "error.timeExpired": "Time is up.",
  "error.timeNotExpired": "Too early.",
} as const satisfies Record<string, Entry>;

export type MessageKey = keyof typeof en;
