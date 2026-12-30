/**
 * Asa v4 Twin Character State Machine (Tali & Milo).
 * Fixed state names match the design handoff so this can move directly to Rive later.
 */

export type CharacterWho = "tali" | "mimo" | "duo";

export type CharacterMood =
  | "idle"
  | "typing"
  | "waiting"
  | "wave"
  | "happy"
  | "listening"
  | "nod"
  | "thinking"
  | "talking"
  | "paused"
  | "celebrate"
  | "sorry";

export type AsaEntry = "talk" | "meet";

export type ProductCharacterEvent =
  | { type: "idle" }
  | { type: "user_typing" }
  | { type: "waiting_room_enter" }
  | { type: "waiting_room_admitted" }
  | { type: "task_completed" }
  | { type: "assistant_listening" }
  | { type: "assistant_note_taking" }
  | { type: "assistant_decision_logged" }
  | { type: "assistant_question_asked" }
  | { type: "assistant_answering" }
  | { type: "assistant_paused" }
  | { type: "assistant_resumed" }
  | { type: "summary_delivering" }
  | { type: "summary_delivered" }
  | { type: "connection_lost" }
  | { type: "connection_restored" }
  | { type: "error_occurred" }
  | { type: "error_retried" };

export interface CharacterStateSnapshot {
  who: CharacterWho;
  mood: CharacterMood;
  /** Used when who === "duo": Tali mood + Milo mood */
  duoMoods?: [CharacterMood, CharacterMood];
  /** True when connection is lost (slack thread .duo.off) */
  offline?: boolean;
  /** Milliseconds before automatically returning to nextMood (null = stays until next event) */
  returnAfterMs: number | null;
  /** State to return to when timer fires */
  returnTo?: Pick<CharacterStateSnapshot, "who" | "mood" | "duoMoods" | "offline">;
}

export function entryCharacter(entry: AsaEntry): "tali" | "mimo" {
  return entry === "meet" ? "mimo" : "tali";
}

/**
 * Deterministic mapping from product event -> character state per handoff/README.md.
 */
export function mapProductEventToCharacter(
  event: ProductCharacterEvent,
  entry: AsaEntry = "talk",
): CharacterStateSnapshot {
  const primary = entryCharacter(entry);

  switch (event.type) {
    case "user_typing":
      return {
        who: "tali",
        mood: "typing",
        returnAfterMs: 1500,
        returnTo: { who: "tali", mood: "idle" },
      };

    case "waiting_room_enter":
      return {
        who: "mimo",
        mood: "waiting",
        returnAfterMs: null,
      };

    case "waiting_room_admitted":
      return {
        who: "mimo",
        mood: "wave",
        returnAfterMs: 1800,
        returnTo: { who: "mimo", mood: "idle" },
      };

    case "task_completed":
      return {
        who: "tali",
        mood: "happy",
        returnAfterMs: 1800,
        returnTo: { who: "tali", mood: "idle" },
      };

    case "assistant_listening":
    case "assistant_resumed":
      return {
        who: "mimo",
        mood: "listening",
        returnAfterMs: null,
      };

    case "assistant_note_taking":
      return {
        who: "mimo",
        mood: "typing",
        returnAfterMs: 1800,
        returnTo: { who: "mimo", mood: "listening" },
      };

    case "assistant_decision_logged":
      return {
        who: "mimo",
        mood: "nod",
        returnAfterMs: 1800,
        returnTo: { who: "mimo", mood: "listening" },
      };

    case "assistant_question_asked":
      return {
        who: "mimo",
        mood: "thinking",
        returnAfterMs: 1400,
        returnTo: { who: "mimo", mood: "talking" },
      };

    case "assistant_answering":
      return {
        who: "mimo",
        mood: "talking",
        returnAfterMs: 2200,
        returnTo: { who: "mimo", mood: "listening" },
      };

    case "assistant_paused":
      return {
        who: "mimo",
        mood: "paused",
        returnAfterMs: null,
      };

    case "summary_delivering":
      return {
        who: "duo",
        mood: "typing",
        duoMoods: ["idle", "typing"],
        returnAfterMs: 1400,
        returnTo: { who: "duo", mood: "celebrate", duoMoods: ["celebrate", "happy"] },
      };

    case "summary_delivered":
      return {
        who: "duo",
        mood: "celebrate",
        duoMoods: ["celebrate", "happy"],
        returnAfterMs: 2400,
        returnTo: { who: "tali", mood: "idle" },
      };

    case "connection_lost":
      return {
        who: "duo",
        mood: "sorry",
        duoMoods: ["sorry", "sorry"],
        offline: true,
        returnAfterMs: null,
      };

    case "connection_restored":
      return {
        who: primary,
        mood: "idle",
        offline: false,
        returnAfterMs: null,
      };

    case "error_occurred":
      return {
        who: primary,
        mood: "sorry",
        returnAfterMs: null,
      };

    case "error_retried":
    case "idle":
    default:
      return {
        who: primary,
        mood: "idle",
        returnAfterMs: null,
      };
  }
}
